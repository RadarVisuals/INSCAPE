export const quadVertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = 0.5 + 0.5 * p;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export const advancePigment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 state;
uniform sampler2D previous;
uniform float time;
uniform float dt;
uniform bool seed;
uniform float spinPhase;
uniform float spinRate;
uniform float tightness;
uniform float pull;

vec2 twist(vec2 p, vec2 c, float turn, float strength) {
  vec2 r = p-c;
  float angle = turn*exp2(-dot(r,r)*strength);
  return c + mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*r;
}
float bell(float x, float width) { return exp2(-x*x*width); }

void main() {
  vec2 extent = vec2(4.7,2.6);
  vec2 p = (uv-0.5)*extent;
  float t = time*0.24;
  vec2 q = twist(p,vec2(-0.49+0.12*sin(t),-0.06),1.85+0.47*sin(t*0.91),2.65);
  q = twist(q,vec2(0.61,0.24+0.12*cos(t*0.73)),-1.47+0.34*sin(t*0.66),3.4);
  float sweep = q.y + 0.18*sin(2.75*q.x-t*0.81) + 0.10*sin(q.x*4.8 + q.y*2.7 + t*0.62);
  float a = sweep + 0.19 + 0.06*sin(q.x*3.0+t);
  float b = sweep - 0.24 + 0.08*cos(4.0*q.x-0.7*t);
  float c = sweep - 0.64 + 0.06*sin(2.0*q.x+t*0.78);
  float ridgeA = bell(a,24.0);
  float ridgeB = bell(b,38.0);
  float ridgeC = bell(c,48.0);
  float shoulder = 0.19 + 0.81*bell((p.x+0.54)*1.12,2.1);
  float height = 0.075 + shoulder*(0.61*ridgeA + 0.38*ridgeB) + (0.18+0.06*cos(q.x*4.2+t))*ridgeC;

  // A travelling spiral has a stable eye. Its crest turns continuously, and
  // at a fixed angle the pigment advances from the outer turn towards the eye.
  vec2 radial=p-vec2(-0.49,-0.06);
  float radius=length(radial);
  vec2 radialDir=radial*inversesqrt(dot(radial,radial)+0.0025);
  float reach=(1.0-smoothstep(0.31,1.02,radius))*(0.32+0.63*tightness);
  float turns=mix(1.0,6.6,tightness)*log(1.0+radius/0.22);
  float phase=turns+spinPhase;
  float spiral=dot(radialDir,vec2(cos(phase),sin(phase)));
  float roll=exp2(-3.4*(1.0-spiral))*smoothstep(0.045,0.26,radius);
  height=mix(height,0.11+0.64*roll+0.12*ridgeA,reach);
  height-=reach*pull*0.064*exp2(-radius*radius*14.0);

  float grainPath = sweep + 0.057*sin(5.5*q.x+8.0*q.y+0.8*sin(9.0*sweep)-t*0.9)
                          + 0.018*cos(13.0*q.x-8.0*sweep+t);
  grainPath=mix(grainPath,0.34*spiral+0.28*radius,reach*0.72);
  float ink = 0.50 + 0.25*sin(grainPath*4.6 + 0.55*q.x)
                   + 0.13*sin(2.6*q.x-1.6*q.y) + 0.08*cos(8.7*grainPath+3.0*q.x);
  float mineral = 0.50 + 0.26*sin(5.3*q.x+4.0*sweep+1.6*sin(6.7*grainPath))
                       + 0.14*sin(12.0*grainPath - 0.52*q.x);
  // Carry dye with two counter-rotating currents. A slow supply of fresh pigment
  // keeps veins alive after repeated filtering on this small simulation grid.
  vec2 s = p-vec2(0.48,0.26);
  vec2 flow = (spinRate*vec2(-radial.y,radial.x)-0.25*pull*radial)*exp2(-radius*radius*3.4)
             -0.17*vec2(-s.y,s.x)*exp2(-dot(s,s)*5.0)
             +vec2(0.023+0.015*sin(4.0*p.y+t), 0.014*cos(p.x*3.0-t));
  vec4 old = texture(previous,uv-flow*dt/extent);
  vec2 dye = seed ? vec2(ink,mineral) : mix(old.gb,vec2(ink,mineral),1.0-exp(-dt*0.8));
  height += (dye.x-0.5)*0.04*shoulder;
  float curl = shoulder*(0.66*bell(a-0.067,78.0) + 0.38*bell(b-0.051,110.0));
  curl=mix(curl,roll*(0.52+0.35*pull),reach);
  state = vec4(clamp(height,0.0,1.0),dye,clamp(curl,0.0,1.0));
}`;

const displacement = `
uniform float crestHeight;
uniform float pull;
vec3 displace(vec2 coord, vec4 paint) {
  vec2 plane=(coord-0.5)*vec2(4.7,2.6);
  vec2 radial=plane-vec2(-0.49,-0.06);
  float local=pull*exp2(-dot(radial,radial)*3.2);
  vec2 inward=-radial*inversesqrt(dot(radial,radial)+0.028);
  vec2 lean=mix(vec2(0.105,-0.34),inward*0.43,local);
  return vec3(plane.x+lean.x*paint.a,paint.r*0.94*crestHeight,plane.y+lean.y*paint.a);
}`;

// The shadow, silhouette and lighting all use the same curled surface.
export const surfaceVertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 grid;
uniform sampler2D pigment;
uniform bool shadowPass;
uniform float aspect;
out vec2 uv;
out vec3 position;
out vec3 lightUV;
${displacement}

vec3 lightSpace(vec3 p) {
  vec3 light = normalize(vec3(-0.74,0.64,0.20));
  vec3 left = normalize(cross(vec3(0,1,0),light));
  return vec3(dot(p,left)/2.75, dot(p,cross(light,left))/2.7, -dot(p,light)/3.1);
}
void main() {
  vec4 state = texture(pigment,grid);
  position = displace(grid,state);
  uv = grid;
  vec3 projected = lightSpace(position);
  lightUV = projected*0.5+0.5;
  if (shadowPass) {
    gl_Position=vec4(projected,1.0);
  } else {
    bool narrow = aspect < 1.2;
    float halfHeight = narrow ? 0.94 : 0.79;
    float eyeOffset = narrow ? -0.34 : 0.0;
    float lift = narrow ? 0.19 : -0.23;
    float y = position.y*0.85-position.z*0.53+lift;
    gl_Position=vec4((position.x-eyeOffset)/(halfHeight*aspect), y/halfHeight,
                     -(position.z*0.85+position.y*0.53)*0.21, 1.0-0.13*position.z);
  }
}`;

export const shadowFragment = `#version 300 es
precision mediump float;
void main() {}
`;

export const materialFragment = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 position;
in vec3 lightUV;
uniform sampler2D pigment;
uniform highp sampler2DShadow shadows;
uniform vec2 texel;
out vec4 color;
${displacement}

vec3 worldAt(vec2 coord) {
  return displace(coord,texture(pigment,coord));
}
void main() {
  vec4 paint = texture(pigment,uv);
  vec3 tangent = worldAt(uv+vec2(texel.x,0.0))-worldAt(uv-vec2(texel.x,0.0));
  vec3 bitangent = worldAt(uv+vec2(0.0,texel.y))-worldAt(uv-vec2(0.0,texel.y));
  vec3 n=normalize(cross(bitangent,tangent));
  if (!gl_FrontFacing && dot(n,vec3(0.0,0.53,0.85))<0.0) n=-n;
  vec3 light=normalize(vec3(-0.74,0.64,0.20));
  vec3 v=normalize(vec3(-position.x*0.1,0.54,0.88));
  float lit=max(dot(n,light),0.0);
  vec3 sc=vec3(lightUV.xy,lightUV.z-0.00055-0.0008*(1.0-lit));
  vec2 tap=vec2(1.5/float(textureSize(shadows,0).x),0);
  float shadow=0.25*(texture(shadows,sc+tap.xyy)+texture(shadows,sc-tap.xyy)
                      +texture(shadows,sc+tap.yxy)+texture(shadows,sc-tap.yxy));
  float strand=paint.g*63.0+2.2*sin(paint.b*7.0)+0.39*sin(27.0*paint.b);
  float band=0.49+0.26*sin(strand*0.70)+0.10*sin(strand*1.67+paint.b);
  float mineral=smoothstep(0.22,0.78,band+0.07*paint.b);
  vec3 shale=mix(vec3(0.055,0.123,0.151),vec3(0.20,0.43,0.44),paint.b);
  vec3 stone=mix(vec3(0.67,0.59,0.46),vec3(0.94,0.91,0.77),paint.b);
  vec3 base=mix(shale,stone,mineral);
  float rust=smoothstep(0.40,0.82,paint.b)*(1.0-smoothstep(0.02,0.17,abs(band-0.45)));
  base=mix(base,vec3(0.65,0.44,0.31),0.64*rust);
  float occlusion=0.69+0.31*smoothstep(0.12,0.55,paint.r);
  vec3 ambient=base*(0.24+0.20*max(n.y,0.0))*occlusion;
  float spec=pow(max(0.0,dot(n,normalize(light+v))),15.0);
  vec3 material=ambient+shadow*(base*lit*0.75 + vec3(0.83,0.78,0.65)*spec*0.24);
  material+=vec3(0.085,0.13,0.145)*pow(1.0-max(0.0,dot(n,v)),3.0)*shadow;
  // Fade the distant low sheet into the back wall; lifted ridges stay in focus.
  float foreground=smoothstep(-1.04,-0.38,position.z+0.41*position.y);
  float distanceShade=mix(0.72,1.07,smoothstep(-0.65,0.75,position.z));
  const vec3 ground=vec3(0.081,0.105,0.113);
  vec3 result=mix(ground,material*distanceShade,foreground);
  // The atmosphere pass uses the spare alpha channel to locate the near folds.
  color=vec4(result,foreground*(0.25+0.75*smoothstep(-0.45,0.95,position.z)));
}`;

export const mistFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene;
uniform sampler2D noiseMap;
uniform float time;
uniform float aspect;
uniform float haze;
uniform float softness;
uniform float baseLod;
out vec4 color;

float noise(vec2 p) {
  vec2 cell=floor(p), f=fract(p);
  return texture(noiseMap,(cell+f*f*(3.0-2.0*f)+0.5)/64.0).r;
}
void main() {
  vec2 unit=vec2(1.0/aspect,1.0);
  vec2 p=uv/unit;
  float t=time*0.12;
  vec2 flow=vec2(noise(p*2.7+vec2(-t,6.1)),noise(p*3.2+vec2(8.7,-t*0.54)));
  vec2 curl=p*vec2(3.0,4.4)+2.0*flow;
  float cloud=noise(curl+vec2(0.32*t,-0.73*t));
  float wisp=noise(curl*2.8+1.8*vec2(cloud,-cloud)-vec2(t*0.34,t*0.42));
  float density=smoothstep(0.22,0.81,0.67*cloud+0.33*wisp);

  // Every focus level covers the same image footprint around this pixel.
  float proximity=textureLod(scene,uv,baseLod+1.6).a;
  vec3 paint=textureLod(scene,uv,baseLod+softness*mix(3.2,1.25,proximity)).rgb;
  float heightInBank=uv.y-0.49-0.11*sin(p.x*3.8+t*0.4);
  float bank=exp2(-5.3*heightInBank*heightInBank);
  float vapor=haze*density*bank*(0.59-0.30*proximity);
  vec3 tint=mix(vec3(0.26,0.34,0.35),vec3(0.52,0.50,0.43),wisp);
  color=vec4(mix(paint,tint,vapor),1.0);
}`;
