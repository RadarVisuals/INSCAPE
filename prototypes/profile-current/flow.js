const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = 0.5 * (p + 1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec3 avatarBody, avatarVein, bannerBody, bannerVein;
uniform float bannerMix;
uniform sampler2D noiseMap;
uniform vec4 travel; // local crossing, forward and return phases
uniform vec4 shape;  // curl, softness, aspect, texture
uniform float smoke;

vec2 turn(vec2 p, vec2 eye, float twist, float falloff) {
  vec2 d = p - eye;
  float angle = twist * exp2(-dot(d,d)*falloff);
  return eye + mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * d;
}

// Coordinates are in noise texels. Mip filtering keeps compressed veins stable in motion.
float noise(vec2 p) {
  vec2 f = fract(p);
  vec2 coord = (floor(p) + f*f*(3.-2.*f) + .5)/128.;
  return textureGrad(noiseMap,coord,dFdx(p)/128.,dFdy(p)/128.).r;
}

void main() {
  vec2 p = (uv - 0.5) * vec2(shape.z, 1.0);
  // Work along a diagonal. The return stream crosses the rising one out of phase.
  vec2 q = mat2(.925,-.38,.38,.925) * p;
  q = turn(q,travel.xy-vec2(.16,.05),1.75*shape.x,68.);
  q = turn(q,travel.xy+vec2(.18,.055),-1.6*shape.x,80.);
  float outward = q.x - travel.z*.22;
  float returning = q.x + travel.w*.19;
  float lift = .14*sin(4.1*q.x-.46*travel.z);
  vec2 billow = vec2(noise(vec2(4.1*outward,4.7*q.y-.19*travel.w)+23.),
                     noise(vec2(4.4*returning,5.3*q.y+.22*travel.z)+62.));
  float spread = .07+.16*smoke;
  float rise = q.y - lift + spread*(billow.x-.5);
  float fall = q.y + .91*lift + .05*sin(6.7*returning) + spread*(billow.y-.5);
  vec2 frontUV = vec2(3.3*outward,8.*rise) + 2.6*billow;
  vec2 backUV = vec2(3.9*returning,-7.*fall) + 2.3*billow.yx + 45.;
  float frontCloud = noise(frontUV);
  float backCloud = noise(backUV);
  float width = .08+.06*shape.y+.12*smoke;
  float front = exp2(-rise*rise/(width*width)) * (.32+.85*frontCloud);
  float back = exp2(-fall*fall/(1.45*width*width)) * (.27+.82*backCloud);
  float under = min(front,back);

  vec2 strand = vec2(6.8*outward,37.*rise) + 3.8*vec2(frontCloud,billow.x);
  float wisps = noise(strand);
  float flecks = noise(strand*vec2(2.6,2.1)+2.5*backCloud);
  float relief = shape.w*(.36*(wisps-.5)+.22*(flecks-.5));
  float light = clamp(.52*front+.29*back+.24*under,0.,1.);
  float bias = .86*clamp(1.38*(front-back)+.65*(billow.y-billow.x)+.55*(wisps-.5),-1.,1.);
  float aWeight = (1.-bannerMix)*(1.-bias);
  float bWeight = bannerMix*(1.+bias);
  float veinTone = clamp(.18+.60*front+.27*(frontCloud-.5)+relief,0.,1.);
  vec3 a = mix(avatarBody,avatarVein,veinTone);
  vec3 b = mix(bannerBody,bannerVein,clamp(.20+.56*back+.24*billow.y-relief*.4,0.,1.));
  vec3 pigment = sqrt((a*aWeight+b*bWeight)/(aWeight+bWeight));
  float veil = smoke*(.08+.16*billow.y)*(.45+.55*backCloud);
  float exposure = .09 + veil + light*(.82+relief);
  color = vec4(.016 + pigment*exposure,1.);
}`;

export function createFlow(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(error);
  }
  gl.useProgram(program);
  const location = name => gl.getUniformLocation(program, name);
  const tones = ['avatarBody','avatarVein','bannerBody','bannerVein'].map(location);
  const bannerMix = location('bannerMix');
  const shape = location('shape'), travel = location('travel');
  const smoke = location('smoke');
  const grain = new Uint8Array(128*128);
  let seed = 41;
  for (let i=0; i<grain.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    grain[i] = seed >>> 24;
  }
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,128,128,0,gl.RED,gl.UNSIGNED_BYTE,grain);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return {
    palette(a, b, ratio) {
      [a.primary,a.accent,b.primary,b.accent].forEach((rgb,i) => {
        gl.uniform3fv(tones[i],rgb.map(channel => channel*channel));
      });
      gl.uniform1f(bannerMix,ratio);
    },
    draw(time, settings, aspect) {
      // The crossing traces a small figure eight on the diagonal flow axis.
      const t = time * 0.21, w = settings.wander / 100;
      const swing = t*.77;
      gl.uniform4f(travel, (.12+.19*w)*Math.sin(swing), (.025+.085*w)*Math.sin(2*swing),
        t*(1.0-.28*w)+w*.67*Math.sin(t*.86), t*.77+w*.71*Math.cos(t*.65));
      gl.uniform1f(smoke,settings.smoke/100);
      gl.uniform4f(shape, settings.curl/100, settings.softness/100, aspect, settings.texture/100);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

