import { quadVertex, advancePigment, surfaceVertex, shadowFragment, materialFragment, mistFragment } from './shaders.js';

const canvas = document.querySelector('canvas');
const surface = document.querySelector('.surface');
const controls = document.querySelector('.controls');
const motion = controls.querySelector('#motion');
const solo = controls.querySelector('#solo');
const status = controls.querySelector('[role="status"]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
const tuning = document.querySelector('#tuning');
const sliders = [...tuning.querySelectorAll('input')];
const reset = controls.querySelector('#reset');
const settings = {};
const saveKey = 'profile-pigment.tuning.v1';

function readSliders() {
  for (const input of sliders) {
    settings[input.id] = input.valueAsNumber;
    const formatted = input.value + input.dataset.unit;
    input.parentElement.querySelector('output').value = formatted;
    input.setAttribute('aria-valuetext', formatted);
  }
}
try {
  const saved = JSON.parse(localStorage.getItem(saveKey));
  for (const input of sliders) {
    if (Number.isFinite(saved?.[input.id])) input.value = String(saved[input.id]);
  }
} catch { /* Sliders also work with browser storage disabled. */ }
readSliders();

function link(vertex, fragment) {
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
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(message);
  }
  const uniforms = {};
  for (let i=0; i<gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const {name} = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

function makeGrid(cols, rows) {
  const vertices = new Float32Array((cols+1)*(rows+1)*2);
  const indices = new Uint16Array(cols*rows*6);
  let v=0, i=0;
  for (let z=0; z<=rows; z++) {
    for (let x=0; x<=cols; x++) {
      vertices[v++]=x/cols;
      vertices[v++]=z/rows;
      if (x===cols || z===rows) continue;
      const a=z*(cols+1)+x, b=a+cols+1;
      indices.set([a,b,a+1,a+1,b,b+1],i);
      i+=6;
    }
  }
  const mesh=gl.createVertexArray();
  gl.bindVertexArray(mesh);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {mesh, count:indices.length};
}

function target(w,h,format,isShadow=false,mipmapped=false) {
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  const levels=mipmapped ? 1+Math.floor(Math.log2(Math.max(w,h))) : 1;
  gl.texStorage2D(gl.TEXTURE_2D,levels,format,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  const frame=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  if (isShadow) {
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
  } else gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Unsupported render target');
  return {frame, texture};
}

function makeRenderer() {
  const simWidth=512, simHeight=288;
  const shadowSize=1024;
  const simulation=link(quadVertex,advancePigment);
  const depth=link(surfaceVertex,shadowFragment);
  const surfacePass=link(surfaceVertex,materialFragment);
  const mist=link(quadVertex,mistFragment);
  const {mesh,count}=makeGrid(320,184);
  const format=gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8;
  const paint=[target(simWidth,simHeight,format),target(simWidth,simHeight,format)];
  const shadow=target(shadowSize,shadowSize,gl.DEPTH_COMPONENT24,true);
  const noise=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,noise);
  const values=new Uint8Array(64*64);
  let noiseSeed=27;
  for (let i=0;i<values.length;i++) {
    noiseSeed=(Math.imul(noiseSeed,1664525)+1013904223)>>>0;
    values[i]=noiseSeed>>>24;
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,64,64,0,gl.RED,gl.UNSIGNED_BYTE,values);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const sceneDepth=gl.createRenderbuffer();
  let scene;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.useProgram(depth.program);
  gl.uniform1i(depth.uniforms.shadowPass,1);
  gl.useProgram(surfacePass.program);
  gl.uniform1i(surfacePass.uniforms.shadows,1);
  gl.uniform2f(surfacePass.uniforms.texel,1/simWidth,1/simHeight);
  gl.useProgram(mist.program);
  gl.uniform1i(mist.uniforms.noiseMap,1);
  let read=0, time=3.0, spinPhase=1.6;
  function resizeScene() {
    const scale=Math.min(1.7,2048/Math.max(canvas.width,canvas.height));
    const width=Math.max(1,Math.round(canvas.width*scale));
    const height=Math.max(1,Math.round(canvas.height*scale));
    if (scene && scene.width===width && scene.height===height) return;
    if (scene) {
      gl.deleteTexture(scene.texture);
      gl.deleteFramebuffer(scene.frame);
    }
    scene={...target(width,height,gl.RGBA8,false,true),width,height};
    gl.bindRenderbuffer(gl.RENDERBUFFER,sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,sceneDepth);
  }
  function advance(dt,seed=false) {
    time+=dt;
    const spinRate=settings.rotation*Math.PI/180;
    spinPhase=(spinPhase+dt*spinRate)%(2*Math.PI);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,paint[1-read].frame);
    gl.viewport(0,0,simWidth,simHeight);
    gl.useProgram(simulation.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,paint[read].texture);
    gl.uniform1f(simulation.uniforms.time,time);
    gl.uniform1f(simulation.uniforms.dt,dt);
    gl.uniform1f(simulation.uniforms.spinPhase,spinPhase);
    gl.uniform1f(simulation.uniforms.spinRate,spinRate);
    gl.uniform1f(simulation.uniforms.tightness,settings.tightness/100);
    gl.uniform1f(simulation.uniforms.pull,settings.pull/100);
    gl.uniform1i(simulation.uniforms.seed,seed ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    read=1-read;
  }
  function draw() {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,paint[read].texture);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(mesh);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadow.frame);
    gl.viewport(0,0,shadowSize,shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.program);
    gl.uniform1f(depth.uniforms.crestHeight,settings.height/100);
    gl.uniform1f(depth.uniforms.pull,settings.pull/100);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.1,2.0);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,scene.frame);
    gl.viewport(0,0,scene.width,scene.height);
    gl.clearColor(0.081,0.105,0.113,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,shadow.texture);
    gl.useProgram(surfacePass.program);
    gl.uniform1f(surfacePass.uniforms.aspect,canvas.width/canvas.height);
    gl.uniform1f(surfacePass.uniforms.crestHeight,settings.height/100);
    gl.uniform1f(surfacePass.uniforms.pull,settings.pull/100);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);

    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.useProgram(mist.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,scene.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,noise);
    gl.uniform1f(mist.uniforms.time,time);
    gl.uniform1f(mist.uniforms.aspect,canvas.width/canvas.height);
    gl.uniform1f(mist.uniforms.baseLod,Math.log2(scene.width/canvas.width));
    gl.uniform1f(mist.uniforms.softness,settings.softness/100);
    gl.uniform1f(mist.uniforms.haze,settings.haze/100);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  advance(0,true);
  return {advance,draw,resizeScene};
}

let renderer;
let playing=!reduced.matches;
let visible=false;
let frame=0, last=null, next=0;
const interval=1000/30;
function tick(now) {
  if (now>=next-0.6) {
    const dt=last===null ? 0 : Math.min(0.12,(now-last)/1000);
    if (dt>0) renderer.advance(dt);
    renderer.draw();
    last=now;
    next+=interval;
    if (next<=now) next=now+interval;
  }
  frame=requestAnimationFrame(tick);
}
function syncPlayback() {
  cancelAnimationFrame(frame);
  last=null;
  next=performance.now();
  motion.hidden=!renderer;
  tuning.disabled=!renderer;
  reset.hidden=!renderer;
  motion.textContent=playing ? 'Pause motion' : 'Play motion';
  if (playing && renderer && visible && !document.hidden) frame=requestAnimationFrame(tick);
}
function resize() {
  if (!renderer) return;
  const {width,height}=canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale=Math.min(devicePixelRatio,1440/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
  if (canvas.width!==w || canvas.height!==h) {
    canvas.width=w; canvas.height=h;
  }
  renderer.resizeScene();
  renderer.draw();
}
function initialize() {
  try { if (gl) renderer=makeRenderer(); }
  catch (error) { console.warn('Pigment preview:',error.message); renderer=null; }
  resize();
  canvas.classList.toggle('ready',Boolean(renderer));
  surface.classList.toggle('with-still',!renderer);
  status.textContent=renderer ? '' : 'Still preview';
  syncPlayback();
}
solo.addEventListener('click',() => {
  const hidden=surface.classList.toggle('solo');
  solo.textContent=hidden ? 'View card' : 'View pigment';
});
motion.addEventListener('click',()=>{ playing=!playing; syncPlayback(); });
function applySliders(resetDye=false) {
  const {tightness,pull}=settings;
  readSliders();
  if (renderer) {
    if (resetDye || tightness!==settings.tightness || pull!==settings.pull) {
      renderer.advance(0,resetDye || !playing);
    }
    renderer.draw();
  }
}
tuning.addEventListener('input',()=>applySliders());
function saveSliders() {
  try { localStorage.setItem(saveKey,JSON.stringify(settings)); } catch {}
}
tuning.addEventListener('change',saveSliders);
reset.addEventListener('click',()=>{
  for (const input of sliders) input.value=input.defaultValue;
  applySliders(true);
  saveSliders();
});
reduced.addEventListener('change',()=>{ playing=!reduced.matches; syncPlayback(); });
document.addEventListener('visibilitychange',syncPlayback);
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  renderer=null; canvas.classList.remove('ready'); surface.classList.add('with-still');
  status.textContent='Still preview'; syncPlayback();
});
canvas.addEventListener('webglcontextrestored',initialize);
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(([entry])=>{ visible=entry.isIntersecting; syncPlayback(); }).observe(canvas);
initialize();
