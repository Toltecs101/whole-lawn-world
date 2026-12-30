// Cartoon models: stepped shading, ink outlines, and every object in the game.
import * as T from './three.module.min.js';
import * as W from './world.js';
const { R, U, height } = W, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = V(0, 1, 0);
export const P = { coral: '#ff4757', turq: '#12d6c4', sun: '#ffc81e', cream: '#fff5dc', violet: '#7c4dff', sky: '#2fb4ff', ink: '#2b1a55', pink: '#ff74c0', lime: '#8dea2e', orange: '#ff8a24', steel: '#c4d2f5', dark: '#43347a', wood: '#a8623a', leaf: '#2fc23c' };

/* ---------- materials ---------- */
const ramp = new T.DataTexture(new Uint8Array([96, 96, 96, 110, 205, 226, 255, 255]), 8, 1, T.RedFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
const SWAY = `
#ifdef LEAFY
 #ifdef USE_INSTANCING
  {vec3 ip=instanceMatrix[3].xyz;float hh=max(transformed.y,0.);float ph=dot(ip,vec3(.7,.9,.8));
  float sw=sin(uT*1.5+ph)*.022+sin(uT*2.7+ph*2.)*.009;float sk=uShake.w*(1.-smoothstep(.6,1.6,length(ip-uShake.xyz)))*sin(uT*34.)*.09;
  transformed.x+=(sw+sk)*hh*hh*.32;transformed.z+=(sw*.6-sk*.7)*hh*hh*.3;transformed.y+=sin(uT*1.9+ph)*.012*hh;}
 #endif
#endif
`;
function toon(leafy, extra = {}) {
  const m = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...extra }); if (leafy) m.defines = { ...m.defines, LEAFY: 1 };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uT: U.uT, uShake: U.uShake }); s.vertexShader = 'uniform float uT;uniform vec4 uShake;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim=smoothstep(.62,.72,1.-max(dot(normalize(vViewPosition),normal),0.));outgoingLight+=diffuseColor.rgb*rim*.22;\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'toon' + leafy; return m;
}
export const paint = toon(0), leafy = toon(1);
function inkMat(leaf) { return new T.ShaderMaterial({ side: T.BackSide, vertexColors: true, defines: leaf ? { LEAFY: 1 } : {}, uniforms: { uT: U.uT, uShake: U.uShake },
  vertexShader: `attribute vec3 aN;uniform float uT;uniform vec4 uShake;varying vec3 vC;void main(){vec3 transformed=position;vec3 n=aN;${SWAY}
   vec4 p=vec4(transformed,1.);vC=color*.2;
   #ifdef USE_INSTANCING
   p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
   #endif
   #ifdef USE_INSTANCING_COLOR
   vC*=instanceColor;
   #endif
   vec4 mv=modelViewMatrix*p;float z=max(-mv.z,.1);mv.xyz+=normalize(normalMatrix*n+1e-5)*min(.0042+.0017*z,.05+.0006*z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `varying vec3 vC;void main(){gl_FragColor=vec4(vC+vec3(.012,.004,.03),1.);\n#include <colorspace_fragment>\n}` }); }
export const ink = inkMat(0), leafInk = inkMat(1);
export const glow = c => new T.MeshBasicMaterial({ color: c });

/* ---------- building blocks ---------- */
export function rbox(w, h, d, r = .06, s = 3) { // box with round edges
  const g = new T.BoxGeometry(1, 1, 1, s, s, s).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, v = V(), q = V(), b = V(w / 2 - r, h / 2 - r, d / 2 - r);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); q.copy(v).normalize(); p.setXYZ(i, b.x * Math.sign(v.x) + q.x * r, b.y * Math.sign(v.y) + q.y * r, b.z * Math.sign(v.z) + q.z * r); n.setXYZ(i, q.x, q.y, q.z); }
  if (s & 1) return g; return g;
}
export class Model { // merges primitives into one coloured, outlined mesh
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; }
  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz)); g = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m);
    const c = new T.Color(color), P = g.attributes.position, S = g.attributes.normal, n = P.count, sum = new Map(), key = i => `${Math.round(P.getX(i) * 2e3)},${Math.round(P.getY(i) * 2e3)},${Math.round(P.getZ(i) * 2e3)}`, ks = [];
    for (let i = 0; i < n; i++) { const k = key(i); ks.push(k); let v = sum.get(k); if (!v) sum.set(k, v = [0, 0, 0]); v[0] += S.getX(i); v[1] += S.getY(i); v[2] += S.getZ(i); }
    for (let i = 0; i < n; i++) { const v = sum.get(ks[i]), l = Math.hypot(...v) || 1; this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(S.getX(i), S.getY(i), S.getZ(i)); this.a.push(v[0] / l, v[1] / l, v[2] / l); this.c.push(c.r, c.g, c.b); } return this;
  }
  box(c, w, h, d, ...t) { return this.add(rbox(w, h, d, Math.min(w, h, d) * .28), c, ...t); }
  soft(c, w, h, d, r, ...t) { return this.add(rbox(w, h, d, r, 5), c, ...t); }
  cyl(c, a, b, h, ...t) { return this.add(new T.CylinderGeometry(a, b, h, 16), c, ...t); }
  ball(c, r, ...t) { const [a, b] = r < .035 ? [6, 4] : r < .08 ? [8, 6] : r < .16 ? [10, 7] : r < .5 ? [12, 9] : [16, 11]; return this.add(new T.SphereGeometry(r, a, b), c, ...t); } // small things get few faces
  blob(c, r, ...t) { return this.add(r < .3 ? new T.SphereGeometry(r, 11, 8) : new T.IcosahedronGeometry(r, 2), c, ...t); }
  half(c, r, ...t) { return this.add(new T.SphereGeometry(r, 18, 7, 0, 6.2832, 0, 1.5708), c, ...t); }
  cone(c, r, h, ...t) { return this.add(new T.ConeGeometry(r, h, 14), c, ...t); }
  ring(c, r, w, ...t) { return this.add(new T.TorusGeometry(r, w, 8, 22), c, ...t); }
  lathe(c, pts, ...t) { return this.add(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 22), c, ...t); }
  stone(c, r, k, ...t) { const g = new T.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + .16 * Math.sin(x * 5 / r + k) * Math.sin(y * 4 / r + k * 2) + .1 * Math.sin(z * 7 / r + k * 3); p.setXYZ(i, x * f, y * f, z * f); } g.computeVertexNormals(); return this.add(g, c, ...t); }
  tube(c, r, a, b, r2 = r) { const A = V(...a), B = V(...b), d = B.clone().sub(A), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(Y, d.clone().normalize())), m = A.add(B).multiplyScalar(.5); return this.add(new T.CylinderGeometry(r2, r, d.length(), r < .03 ? 5 : r < .07 ? 7 : 10), c, m.x, m.y, m.z, q.x, q.y, q.z); }
  eyes(x, y, z, r, look = 0) { for (const s of [-1, 1]) this.ball('#ffffff', r, s * x, y, z, 0, 0, 0, 1, 1.15, .5).ball('#2a1748', r * .62, s * (x - look), y - r * .08, z - r * .36, 0, 0, 0, 1, 1.1, .5).ball('#ffffff', r * .24, s * x - r * .18, y + r * .28, z - r * .66); return this; }
  geo() { const g = new T.BufferGeometry(); for (const [n, a] of [['position', this.p], ['normal', this.n], ['color', this.c], ['aN', this.a]]) g.setAttribute(n, new T.Float32BufferAttribute(a, 3)); return g; }
  mesh(shadow = true, line = true) { const g = this.geo(), m = new T.Mesh(g, paint); m.castShadow = shadow; m.receiveShadow = shadow; if (line) m.add(new T.Mesh(g, ink)); return m; }
}
export function stand(o, dir, turn = 0, sink = 0) { o.position.copy(dir).multiplyScalar(R + height(dir) - sink); o.quaternion.setFromUnitVectors(Y, dir).multiply(new T.Quaternion().setFromAxisAngle(Y, turn)); return o; }

export class Parts { // many copies of one shape, with outline
  constructor(scene, model, max, { leaf = false, tint = false, shadow = true, line = true, mat } = {}) {
    const g = model.geo ? model.geo() : model; this.m = new T.InstancedMesh(g, mat || (leaf ? leafy : paint), max); this.m.castShadow = shadow; this.m.receiveShadow = shadow; this.m.frustumCulled = false; this.max = max; scene.add(this.m);
    if (tint) this.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    if (line) { this.l = new T.InstancedMesh(g, leaf ? leafInk : ink, max); this.l.instanceMatrix = this.m.instanceMatrix; this.l.instanceColor = this.m.instanceColor; this.l.frustumCulled = false; scene.add(this.l); } this.n = 0;
  }
  start() { this.n = 0; return this; }
  put(mat, col) { if (this.n >= this.max) return; this.m.setMatrixAt(this.n, mat); if (col && this.m.instanceColor) this.m.setColorAt(this.n, col); this.n++; }
  done() { this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; if (this.l) this.l.count = this.n; this.m.visible = this.n > 0; if (this.l) this.l.visible = this.n > 0; }
}
class Field { // scenery: only what is above the horizon gets drawn
  constructor(scene, list, model, leaf, sink = .06) { const o = new T.Object3D(); this.list = list.map(t => { stand(o, t.dir, t.a, sink); o.scale.setScalar(t.s); o.updateMatrix(); const v = .92 + W.rnd() * .16; return { d: t.dir, m: o.matrix.clone(), c: new T.Color(v, v, v * (.96 + W.rnd() * .06)) }; }); this.p = new Parts(scene, model, list.length, { leaf, tint: true }); }
  show(p, range) { const c = Math.cos(range / R); this.p.start(); for (const t of this.list) if (!p || t.d.dot(p) > c) this.p.put(t.m, t.c); this.p.done(); }
}

/* ---------- scenery ---------- */
export function makeScenery(scene) {
  const S = W.scenery, F = [], add = (l, m, leaf = false, sink) => F.push(new Field(scene, l, m, leaf, sink)), trunk = (c = P.wood) => new Model().tube(c, .25, [0, 0, 0], [.05, 1.1, 0], .17).tube(c, .17, [.05, 1.05, 0], [0, 2.3, 0], .13).tube(c, .09, [.03, 1.5, 0], [.55, 2.2, .1], .06).tube(c, .13, [0, .05, 0], [-.42, -.06, .16], .06).tube(c, .13, [0, .05, 0], [.3, -.06, -.3], .06).tube(c, .13, [0, .05, 0], [.24, -.06, .36], .06);
  const crown = (m, a, b, c, d) => m.blob(a, 1.3, 0, 2.95).blob(b, .95, .82, 3.35, .28).blob(a, 1, -.72, 3.2, -.4).blob(b, .8, -.3, 3.3, .8).blob(c, .86, .08, 4.05, .05).blob(d, .5, .42, 4.45, .3);
  const fruit = (m, c, r, n = 7) => { for (let k = 0; k < n; k++) { const a = k * 2.4, y = 2.35 + (k % 4) * .5, q = 1.28 - Math.abs(y - 3) * .22; m.ball(c, r, Math.cos(a) * q, y, Math.sin(a) * q); } return m; };
  add(S.round, fruit(crown(trunk(), '#1fae3a', '#46d13c', '#7ee83f', '#b8f85a'), '#ff3b4e', .12), true); add(S.cherry, crown(trunk('#7d4a5c'), '#ff6fb5', '#ff92cb', '#ffb3dd', '#ffe0f2'), true); add(S.amber, crown(trunk('#8a5a34'), '#ff7a1f', '#ff9a26', '#ffbe35', '#ffe05c'), true);
  add(S.puff, trunk('#f7e8d0').blob('#12b8b0', 1.35, 0, 3.1, 0, 0, 0, 0, 1, .92, 1).ring('#6cf0dc', 1.3, .13, 0, 3.1, 0, 1.57).ring('#6cf0dc', 1, .12, 0, 3.86, 0, 1.57).ring('#0c8f96', 1.08, .12, 0, 2.35, 0, 1.57).blob('#9ffbe6', .42, 0, 4.42), true);
  add(S.pine, new Model().tube(P.wood, .22, [0, 0, 0], [0, 1.4, 0], .16).cone('#0a8f78', 1.45, 1.7, 0, 1.75).cone('#12ab88', 1.18, 1.6, 0, 2.65).cone('#27c79a', .88, 1.45, 0, 3.55).cone('#62e6b4', .52, 1.05, 0, 4.35).ball('#ffe14a', .11, .9, 1.5, .7).ball('#ff5f8f', .11, -.85, 1.6, .75).ball('#ffe14a', .1, -.5, 2.55, .75).ball('#6fd3ff', .1, .7, 2.5, -.5), true);
  const moss = (m, x, y, z, s) => m.blob('#5fdc3f', .36 * s, x, y, z, 0, 0, 0, 1.3, .42, 1.15);
  add(S.rock, moss(moss(new Model().stone('#9aa0e0', .82, 1, 0, .36, 0, 0, 0, 0, 1.12, .86, 1).stone('#b9bcf2', .46, 2, .72, .2, .32).stone('#8288cf', .36, 3, -.66, .16, .42), -.12, 1.02, .02, 1.1), .72, .6, .3, .6), false, .1);
  add(S.stack, moss(new Model().stone('#a694e6', .74, 4, 0, .22, 0, 0, 0, 0, 1.1, .52, 1).stone('#c3b4f7', .56, 5, .06, .72, 0, 0, 1, 0, 1.1, .5, 1).stone('#8f83d6', .4, 6, -.05, 1.1, .03, 0, 2, 0, 1.1, .5, 1), 0, 1.32, .02, .7), false, .1);
  { const m = moss(new Model().stone('#8fb4f0', 1.05, 7, 0, .5, 0, 0, 0, 0, 1.1, .85, .95), .1, 1.36, .1, 1.5); for (const s of [-1, 1]) m.add(new T.TorusGeometry(.13, .032, 6, 12, 3.14), P.ink, s * .3, .72, 1.02, -.25, 0, 3.14).ball(P.pink, .1, s * .52, .56, .94, 0, 0, 0, 1, .7, .4); m.add(new T.TorusGeometry(.09, .028, 6, 12, 3.14), P.ink, 0, .52, 1.1, -.1, 0, 3.14); add(S.sleepy, m, false, .14); }
  add(S.stump, new Model().cyl('#a8623a', .36, .5, .52, 0, .26).cyl('#ffd9a0', .33, .33, .04, 0, .53).ring('#e0a066', .2, .02, 0, .555, 0, 1.57).ring('#e0a066', .1, .018, 0, .555, 0, 1.57).tube('#a8623a', .14, [.2, .05, .2], [.6, -.04, .5], .06).tube('#a8623a', .14, [-.2, .05, .1], [-.62, -.04, .3], .06).cyl(P.cream, .03, .04, .16, .44, .34, .1).half(P.coral, .1, .44, .4, .1).cyl(P.cream, .025, .03, .12, .5, .22, -.06).half(P.coral, .075, .5, .26, -.06));
  { const m = new Model().blob('#17a84c', .55, 0, .36, 0, 0, 0, 0, 1.1, .85, 1).blob('#3ccf4e', .42, .42, .32, .2).blob('#29bb4a', .4, -.4, .3, -.1).blob('#6ae556', .34, .02, .66, .06); for (let k = 0; k < 11; k++) { const a = k * 2.4, y = .3 + (k % 4) * .15, q = .62 - Math.abs(y - .4) * .3; m.ball(k % 3 ? '#4a7bff' : '#ff5fa8', .065, Math.cos(a) * q, y, Math.sin(a) * q); } add(S.bush, m, true); }
  add(S.shroom, new Model().cyl(P.cream, .07, .12, .5, 0, .25).half('#ff4d6d', .34, 0, .42).cyl('#ffd9e0', .33, .1, .06, 0, .4).ball('#ffffff', .065, .16, .69, .1).ball('#ffffff', .055, -.14, .66, .18).ball('#ffffff', .05, -.02, .74, -.12).cyl(P.cream, .04, .06, .26, .24, .13, .14).half('#ff9a3d', .17, .24, .23, .14));
  add(W.steps, new Model().stone('#ffe9c4', .3, 8, 0, .02, 0, 0, 0, 0, 1.2, .24, 1), false, 0);
  add(W.lamps, new Model().cyl(P.dark, .05, .07, 1.7, 0, .85).cyl(P.dark, .13, .16, .12, 0, .06).ball('#fff1a0', .19, 0, 1.86).cone(P.coral, .27, .2, 0, 2.08).ball(P.sun, .05, 0, 2.2));

  const spin = [], big = (o, p, a, s) => { const m = stand(o, p.dir, a, s); m.userData.dir = p.dir; scene.add(m); return m; };
  { // cottage and its garden
    const m = new Model().soft('#fff0cd', 4.2, 2.6, 3.2, .3, 0, 1.25).add(new T.CylinderGeometry(2.75, 2.75, 4.8, 3), P.coral, 0, 3.15, 0, 0, 0, 1.5708, .8, 1, .98).soft('#ff7d6b', 5, .22, .5, .1, 0, 2.3, 1.95).soft(P.turq, .95, 1.75, .16, .08, -.8, .85, 1.62).ball(P.sun, .06, -.5, .85, 1.73).soft('#8ee6ff', .95, .85, .12, .06, 1, 1.35, 1.62).box('#ffffff', .08, .85, .16, 1, 1.35, 1.64).box('#ffffff', .95, .08, .16, 1, 1.35, 1.64).box('#ff9a3d', 1.15, .24, .3, 1, .82, 1.74).box('#e8874f', .62, 1.8, .62, 1.2, 4.05, -.5).box(P.cream, .78, .18, .78, 1.2, 4.95, -.5); for (let k = 0; k < 5; k++) m.ball(['#ff5fa8', '#ffe14a', '#8f5bff'][k % 3], .1, .6 + k * .2, 1.0, 1.78); for (let k = 0; k < 15; k++) { const a = .75 + k * .34; if (k === 14) continue; m.box('#ffffff', .16, .75, .09, Math.cos(a) * 4.9, .34, Math.sin(a) * 4.9 * .95, 0, -a + 1.57, 0); } for (let k = 0; k < 13; k++) { const a = .75 + k * .34, b = a + .34; m.tube('#ffffff', .04, [Math.cos(a) * 4.9, .45, Math.sin(a) * 4.65], [Math.cos(b) * 4.9, .45, Math.sin(b) * 4.65]); } for (let k = 0; k < 4; k++) { const x = 3 + (k & 1) * .8, z = -1.4 + (k >> 1) * 1; m.ball(P.orange, .3, x, .2, z, 0, 0, 0, 1.15, .85, 1.15).cyl('#2fa03c', .04, .05, .16, x, .5, z); }
    const c = big(m.mesh(), W.cottage, 2.2); spin.push((dt, api) => { if (Math.random() < dt * 1.4) api.smoke(c.localToWorld(V(1.2, 5.2, -.5)), W.cottage.dir, .9); });
  }
  { // windmill
    const g = new T.Group(); g.add(new Model().lathe('#fff3d6', [[0, 0], [1.95, 0], [1.75, 2], [1.3, 5], [1.18, 6], [0, 6]]).ring(P.sky, 1.72, .1, 0, 2.2, 0, 1.57).ring(P.sky, 1.4, .09, 0, 4.4, 0, 1.57).lathe(P.sky, [[1.5, 0], [1.35, .5], [.8, 1.2], [0, 1.65]], 0, 5.95).ball(P.sun, .16, 0, 7.7).soft(P.coral, .85, 1.6, .24, .1, 0, .8, 1.78, -.1).ball(P.sun, .06, .25, .85, 1.95).cyl('#8ee6ff', .3, .3, .16, 0, 3.4, 1.55, 1.45).tube(P.wood, .13, [0, 5.6, .9], [0, 5.6, 1.9]).mesh());
    const s = new Model().ball(P.coral, .24, 0, 0, .05); for (let k = 0; k < 4; k++) { const a = k * 1.5708; s.box(P.wood, .13, 3.8, .1, -Math.sin(a) * 1.9, Math.cos(a) * 1.9, 0, 0, 0, a).soft([P.pink, P.sun, P.turq, P.lime][k], .85, 2.8, .07, .03, -Math.sin(a) * 2.3 + Math.cos(a) * .42, Math.cos(a) * 2.3 + Math.sin(a) * .42, .03, 0, 0, a); } const m = s.mesh(); m.position.set(0, 5.6, 1.9); g.add(m); spin.push(dt => m.rotation.z += dt * .8); big(g, W.windmill, 1);
  }
  { const m = new Model(); for (let k = 0; k < 5; k++) m.cyl(k & 1 ? P.coral : '#ffffff', 1.38 - k * .13 - .13, 1.38 - k * .13, 1.5, 0, .75 + k * 1.5); m.cyl(P.dark, 1.15, 1.05, .2, 0, 7.6).cyl('#fff1a0', .52, .52, 1, 0, 8.2).lathe(P.turq, [[.95, 0], [.7, .4], [0, .95]], 0, 8.7).ball(P.sun, .13, 0, 9.75).soft(P.sky, .75, 1.4, .3, .1, 0, .7, 1.25).stone('#9aa0e0', .5, 3, 1.5, .1, .4).stone('#b9bcf2', .4, 5, -1.45, .1, .6); big(m.mesh(), W.lighthouse, 0); }
  big(new Model().lathe(P.cream, [[0, 0], [.85, 0], [.62, 1.4], [.5, 3.2], [.6, 4.3], [0, 4.4]]).half('#a34dff', 2.7, 0, 4, 0, 0, 0, 0, 1, .8, 1).lathe('#ffd3f5', [[2.68, 0], [2.2, -.18], [.5, -.3], [0, -.3]], 0, 4.03).ball('#ffe14a', .48, 1.3, 5.55, .9, 0, 0, 0, 1, .6, 1).ball('#ffe14a', .38, -1.2, 5.7, .8, 0, 0, 0, 1, .6, 1).ball('#ffe14a', .42, .2, 5.95, -1.2, 0, 0, 0, 1, .6, 1).ball('#ffe14a', .32, -1.95, 5, -.8, 0, 0, 0, 1, .8, 1).soft(P.wood, .6, .95, .2, .09, 0, .48, .74, -.1).cyl('#fff1a0', .17, .17, .14, 0, 2.3, .55, 1.5).cyl(P.cream, .16, .22, 1, 1.6, .5, .7).half(P.pink, .62, 1.6, .9, .7).mesh(), W.bigShroom, 0);
  { // pond dressing: lily pads, lotus, reeds
    const lily = [], reed = []; for (const p of W.ponds) { const [a, b] = W.basis(p.dir), n = Math.round(p.rad * 1.1), at = (r, t) => p.dir.clone().addScaledVector(a, Math.cos(t) * r / R).addScaledVector(b, Math.sin(t) * r / R).normalize(); for (let k = 0; k < n; k++) lily.push({ d: at(p.rad * (.35 + W.rnd() * .5), W.rnd() * 6.28), l: p.level, s: .7 + W.rnd() * .7 }); for (let k = 0; k < n * 2; k++) { const d = at(p.rad + .1 + W.rnd() * .5, k < n ? W.rnd() * 1.4 : 3 + W.rnd() * 1.2); if (W.ponds.every(q => q === p || W.dist(d, q.dir) > q.rad + .6)) reed.push({ dir: d, s: .75 + W.rnd() * .6, a: W.rnd() * 6 }); } }
    const o = new T.Object3D(), pm = lily.map((t, i) => { o.position.copy(t.d).multiplyScalar(R + t.l + .015); o.quaternion.setFromUnitVectors(Y, t.d).multiply(new T.Quaternion().setFromAxisAngle(Y, i * 2.1)); o.scale.setScalar(t.s); o.updateMatrix(); return { d: t.d, m: o.matrix.clone(), c: new T.Color(1, 1, 1) }; });
    const pad = new Model().add(new T.CylinderGeometry(.42, .42, .035, 18, 1, false, .35, 5.6), '#22c552').cone('#ff8fd0', .15, .2, .06, .1, .05).cone('#ffd0ee', .1, .24, .06, .13, .05).ball(P.sun, .05, .06, .22, .05), f = new Field(scene, [], pad, false); f.list = pm; f.p = new Parts(scene, pad, pm.length, { tint: true }); F.push(f);
    add(reed, new Model().tube('#2fb54a', .02, [0, -.3, 0], [.03, 1.2, 0]).tube('#9a5a34', .055, [.025, 1, 0], [.035, 1.35, 0]).tube('#2fb54a', .018, [.14, -.3, .05], [.24, .95, .1]).tube('#9a5a34', .05, [.22, .8, .09], [.25, 1.1, .1]).tube('#46cf5a', .025, [-.1, -.3, 0], [-.38, .8, .1], .004).tube('#46cf5a', .025, [.05, -.3, -.1], [.2, .85, -.3], .004), true, 0);
  }
  { // clouds
    const g = new T.Group(), mat = new T.MeshToonMaterial({ color: '#ffffff', gradientMap: ramp, emissive: '#b9a8ff', emissiveIntensity: .42, fog: false }), geo = new Model().blob('#fff', 2.2, 0, 0, 0, 0, 0, 0, 1.3, .8, 1).blob('#fff', 1.7, 2.6, -.25, .3, 0, 0, 0, 1.1, .75, 1).blob('#fff', 1.6, -2.5, -.35, -.2, 0, 1, 0, 1.1, .7, 1).blob('#fff', 1.5, .7, 1.1, .1).blob('#fff', 1.1, -1, .9, .5).blob('#fff', .9, 4, -.5, .1, 0, 0, 0, 1.1, .7, 1).geo(), n = 30, m = new T.InstancedMesh(geo, mat, n), o = new T.Object3D(); for (let i = 0; i < n; i++) { const d = W.randDir(); o.position.copy(d).multiplyScalar(R + 16 + W.rnd() * 10); o.quaternion.setFromUnitVectors(Y, d).multiply(new T.Quaternion().setFromAxisAngle(Y, i * 2.3)); o.scale.setScalar(.7 + W.rnd() * .9); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.frustumCulled = false; g.add(m); scene.add(g); spin.push(dt => g.rotation.y += dt * .009);
  }
  return { spin, show(p, range) { for (const f of F) f.show(p, range); } };
}

/* ---------- the spaceship ---------- */
export function makeShip() {
  const g = new T.Group(), s = g.shell = new T.Group(); g.add(s); // shell squashes and stretches; feet stay put
  const legs = new Model(); for (let k = 0; k < 3; k++) { const a = k * 2.0944 + 1.0472, c = Math.cos(a), n = Math.sin(a); legs.tube(P.dark, .13, [c * 1.05, .95, n * 1.05], [c * 1.75, .2, n * 1.75], .1).lathe(P.sun, [[0, .24], [.2, .22], [.42, .06], [.42, 0], [0, 0]], c * 1.8, 0, n * 1.8).ball(P.coral, .16, c * 1.05, .98, n * 1.05); } g.legs = legs.mesh(); g.add(g.legs);
  const b = new Model().lathe(P.turq, [[0, .55], [.7, .58], [1.25, .85], [1.6, 1.3], [1.66, 1.6]]).lathe(P.cream, [[1.66, 1.6], [1.62, 2.1], [1.42, 2.65], [1.12, 3.05]]).lathe(P.coral, [[1.12, 3.05], [.98, 3.2], [.86, 3.26], [0, 3.28]]).ring(P.sun, 1.67, .1, 0, 1.6, 0, 1.57).ring(P.violet, 1.1, .09, 0, 3.06, 0, 1.57).cyl(P.dark, .5, .62, .3, 0, .5);
  for (let k = 0; k < 3; k++) { const a = k * 2.0944 + 2.0944, h = new T.Shape(); h.moveTo(0, 0); h.quadraticCurveTo(.9, -.1, 1.05, -1); h.quadraticCurveTo(.6, -.72, -.1, -.95); h.closePath(); b.add(new T.ExtrudeGeometry(h, { depth: .12, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2, steps: 1, curveSegments: 6 }), P.coral, Math.cos(a) * 1.42, 2.35, Math.sin(a) * 1.42, 0, -a, 0); }
  b.ring(P.sun, .62, .1, 0, 2.42, 1.28, -.36).ring(P.dark, .5, .05, 0, 2.42, 1.34, -.36).add(new T.CircleGeometry(.52, 20), '#3a2a86', 0, 2.42, 1.3, -.36); // porthole
  b.lathe(P.violet, [[.52, 0], [.62, .32], [.92, .62], [.98, .6], [.7, .2], [.6, -.1]], 0, .72, 1.5, .95).ring(P.sun, .96, .07, 0, 1.1, 2.0, -.62); // grass scoop
  for (let k = 0; k < 5; k++) b.cone('#ffffff', .1, .2, Math.sin((k - 2) * .42) * .78, .87 + Math.cos((k - 2) * .42) * .62, 1.75 + Math.cos((k - 2) * .42) * .42, 2.3, 0, 0);
  b.box(P.dark, .5, .34, .16, -1.12, 1.18, 1.18, 0, -.75, 0).box(P.sun, .36, .1, .2, -1.14, 1.16, 1.2, 0, -.75, 0); // coin slot
  s.add(b.mesh());
  const glass = new T.Mesh(new T.SphereGeometry(.52, 18, 12), new T.MeshToonMaterial({ color: '#8ff4ff', gradientMap: ramp, transparent: true, opacity: .16, depthWrite: false })); glass.position.set(0, 2.42, 1.27); glass.scale.set(1, 1, .62); s.add(glass);
  g.pilot = new T.Group(); g.pilot.position.set(0, 2.24, 1.36); g.pilot.scale.setScalar(1.05); g.pilot.add(new Model().ball('#7dff5c', .24, 0, .18, 0, 0, 0, 0, 1.15, 1, .9).ball(P.violet, .2, 0, -.12, 0).tube('#7dff5c', .02, [-.09, .38, 0], [-.16, .54, .02]).tube('#7dff5c', .02, [.09, .38, 0], [.16, .54, .02]).ball(P.pink, .05, -.16, .56, .02).ball(P.pink, .05, .16, .56, .02).ball('#ffffff', .1, -.11, .22, .17, 0, 0, 0, 1, 1.2, .6).ball('#ffffff', .1, .11, .22, .17, 0, 0, 0, 1, 1.2, .6).ball('#26123f', .062, -.1, .21, .225, 0, 0, 0, 1, 1.2, .6).ball('#26123f', .062, .1, .21, .225, 0, 0, 0, 1, 1.2, .6).add(new T.TorusGeometry(.06, .016, 6, 10, 3.14), '#26123f', 0, .1, .215, .2, 0, 3.14).mesh(false));
  g.wave = new T.Group(); g.wave.position.set(.2, -.02, .06); g.wave.add(new Model().tube('#7dff5c', .045, [0, 0, 0], [.16, .2, .06]).ball('#7dff5c', .065, .17, .22, .06).mesh(false)); g.pilot.add(g.wave); s.add(g.pilot);
  g.barrel = new T.Group(); g.barrel.position.set(0, 3.1, 0); g.barrel.rotation.x = -.3; g.tube = new T.Group(); g.barrel.add(g.tube); g.tube.add(new Model().lathe(P.steel, [[.62, 0], [.6, .5], [.56, 1.15], [.7, 1.4], [.62, 1.42], [.46, 1.2], [.46, .1]]).ring(P.sun, .62, .075, 0, .42, 0, 1.57).ring(P.sun, .6, .075, 0, .82, 0, 1.57).ring(P.coral, .68, .1, 0, 1.38, 0, 1.57).mesh()); s.add(g.barrel);
  g.lights = []; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + .35, m = new T.Mesh(new T.SphereGeometry(.09, 10, 8), glow(P.sun)); m.position.set(Math.cos(a) * 1.71, 1.84, Math.sin(a) * 1.71); s.add(m); g.lights.push(m); }
  g.flame = new T.Group(); for (const [c, r, h] of [['#ff7a1f', .6, 2.4], ['#ffe14a', .4, 1.8], ['#ffffff', .2, 1.1]]) { const m = new T.Mesh(new T.ConeGeometry(r, h, 14), glow(c)); m.rotation.x = Math.PI; m.position.y = .4 - h / 2; g.flame.add(m); } g.flame.visible = false; g.add(g.flame);
  g.beam = new T.Mesh(new T.CylinderGeometry(.5, 1, 44, 14, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { o: { value: .2 } }, vertexShader: 'varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;uniform float o;void main(){gl_FragColor=vec4(1.,.35,.75,o*(1.-y)*(1.-y));}' })); g.beam.position.y = 27; g.add(g.beam);
  g.traverse(o => o.frustumCulled = false); return g;
}
export function makePad(built) {
  const m = new Model(); if (built) { m.lathe('#7a6cd8', [[0, .1], [3.3, .1], [3.55, 0]]).ring(P.sun, 2.9, .07, 0, .1, 0, 1.57, 0, 0, 1, 1, .5).ring(P.cream, 1.2, .06, 0, .1, 0, 1.57, 0, 0, 1, 1, .5); for (let k = 0; k < 8; k++) { const a = k * .785 + .39; m.half(k & 1 ? P.coral : P.turq, .17, Math.cos(a) * 3.35, .06, Math.sin(a) * 3.35); } } else m.ring('#ffffff', 2.6, .06, 0, .03, 0, 1.57, 0, 0, 1, 1, .4).cyl(P.wood, .06, .07, 1.7, 0, .85).soft(P.cream, 1.5, .85, .12, .06, 0, 1.55, .06).ring(P.violet, .24, .05, 0, 1.55, .13).ball(P.violet, .08, 0, 1.55, .13);
  return m.mesh();
}
export function makeBale() { return new Model().soft('#55d62f', .9, .9, .9, .24).soft('#8df04a', .7, .94, .7, .2).ring(P.sun, .56, .07, 0, 0, 0, 0, .785, 0, 1, 1, .9).ring(P.pink, .56, .07, 0, 0, 0, 0, -.785, 0, 1, 1, .9).tube('#2fa02a', .03, [0, .4, 0], [.2, .75, .1]).tube('#2fa02a', .03, [.1, .4, .1], [-.1, .7, .2]).mesh(false); }

/* ---------- mowers ---------- */
export const MODELS = [
  { name: 'Sprout', body: P.coral, trim: P.cream, base: .9, step: .2, ride: false },
  { name: 'Dash', body: P.turq, trim: P.sun, base: 1.7, step: .2, ride: false },
  { name: 'Glide', body: P.violet, trim: P.pink, base: 2.4, step: .25, ride: false, hover: true },
  { name: 'Rover', body: P.sun, trim: P.coral, base: 3.3, step: .3, ride: true },
  { name: 'Comet', body: '#ff5fb0', trim: P.turq, base: 4.4, step: .35, ride: true, hover: true },
  { name: 'Nova', body: P.sky, trim: P.sun, base: 5.6, step: .4, ride: true, hover: true }
];
export const widthOf = (m, s) => MODELS[m].base + MODELS[m].step * s;
export const aheadOf = m => MODELS[m].ride ? 2.55 : 1.85;
const rotorGeo = new Model(); for (let k = 0; k < 3; k++) rotorGeo.box('#e9fbff', .8, .04, .16, .2 * Math.cos(k * 2.094), 0, .2 * Math.sin(k * 2.094), 0, -k * 2.094, 0, .5, 1, 1); rotorGeo.ball(P.ink, .1, 0, .02, 0, 0, 0, 0, 1, .6, 1);
const rotorG = rotorGeo.geo();
export function makeMower(mi, mouth, bodyCol) {
  const d = MODELS[mi], W0 = widthOf(mi, mouth), col = bodyCol || d.body, trim = d.trim, g = new T.Group(), b = new Model(), ride = d.ride, z = -aheadOf(mi), lift = d.hover ? .1 : 0; g.info = d; g.rotors = []; g.wings = []; g.width = W0; g.body = new T.Group(); g.add(g.body);
  const mid = Math.min(W0, ride ? 1.9 : 1.15), side = (W0 - mid) / 2, segs = side > .04 ? Math.max(1, Math.ceil(side / 1.35)) : 0;
  const pod = (m, w, x, deep) => { m.soft(col, w, .24, deep, .1, x, .3 + lift, z).soft(trim, w + .02, .07, deep + .05, .03, x, .2 + lift, z).soft(P.ink, w * .9, .12, .06, .03, x, .17 + lift, z - deep / 2 - .01); const t = Math.max(2, Math.round(w / .2)); for (let i = 0; i < t; i++) m.cone('#ffffff', .05, .11, x + ((i + .5) / t - .5) * w * .86, .22 + lift, z - deep / 2 - .03, 3.14); }; // the mouth, teeth and all
  const spinner = (par, x, r) => { const m = new Model().ring(trim, r, .035, 0, 0, 0, 1.57).cyl(P.ink, r * .96, r * .96, .02, 0, -.02); const o = m.mesh(false); o.position.set(x, .43 + lift, z); par.add(o); const s = new T.Mesh(rotorG, paint); s.scale.setScalar(r * 1.35); s.position.y = .03; o.add(s); g.rotors.push(s); };
  const deep = ride ? .95 : .78; pod(b, mid, 0, deep);
  for (const s of [-1, 1]) { let par = g.body, px = 0, x0 = s * mid / 2; const list = []; for (let k = 0; k < segs; k++) { const w = side / segs, p = new T.Group(), m = new Model(); p.position.set(x0 - px, .3 + lift, 0); pod(m, w + .02, s * w / 2, deep * .92); const o = m.mesh(); o.position.y = -.3 - lift; p.add(o); if (w > .3) { const q = new T.Group(); q.position.y = -.3 - lift; p.add(q); spinner(q, s * w / 2, Math.min(.3, w * .4)); } par.add(p); list.push({ g: p, s, x: x0 + s * w / 2, w, a: 1.25, v: 0 }); px = x0; x0 += s * w; par = p; } g.wings.push(...list); }
  const wheel = (x, y, zz, r, w) => { b.cyl(P.ink, r, r, w, x, y, zz, 0, 0, 1.57).cyl(trim, r * .58, r * .58, w + .03, x, y, zz, 0, 0, 1.57).cyl('#ffffff', r * .22, r * .22, w + .05, x, y, zz, 0, 0, 1.57); };
  const jet = (x, zz, r) => { b.lathe(P.steel, [[r, 0], [r * 1.15, .1], [r * .7, .2], [0, .2]], x, .12 + lift, zz); const o = new T.Mesh(new T.CylinderGeometry(r * .9, r * .5, .16, 14, 1, true), new T.MeshBasicMaterial({ color: '#7dfcff', transparent: true, opacity: .75, side: T.DoubleSide, depthWrite: false })); o.position.set(x, .08, zz); g.body.add(o); (g.jets = g.jets || []).push(o); };
  if (!ride) {
    b.soft(col, mid * .74, .2, .52, .09, 0, .48 + lift, z + .02).cyl(P.steel, .19, .22, .16, 0, .62 + lift, z - .02).cyl(trim, .15, .17, .1, 0, .74 + lift, z - .02).ball(P.coral, .06, 0, .81 + lift, z - .02).tube(P.steel, .045, [mid * .26, .56 + lift, z + .1], [mid * .4, .72 + lift, z + .28], .06); g.pipe = V(mid * .42, .76 + lift, z + .3);
    b.eyes(.17, .5 + lift, z - .27, .1); if (d.hover) { jet(-mid * .36, z + .2, .15); jet(mid * .36, z + .2, .15); jet(0, z - .25, .15); } else for (const s of [-1, 1]) { wheel(s * (mid / 2 + .02), .17, z + .36, .17, .11); wheel(s * (mid / 2 - .1), .13, z - .44, .13, .1); }
    const h = Math.min(.3, mid * .27); for (const s of [-1, 1]) b.tube(P.steel, .028, [s * h, .42 + lift, z + .3], [s * .29, 1.1, -.84]); b.tube(P.steel, .024, [-.29, 1.1, -.84], [.29, 1.1, -.84]).tube(P.ink, .038, [-.35, 1.1, -.84], [-.2, 1.1, -.84]).tube(P.ink, .038, [.2, 1.1, -.84], [.35, 1.1, -.84]);
    g.bag = new T.Group(); g.bag.position.set(0, .5 + lift, z + .62); g.bag.add(new Model().add(new T.SphereGeometry(.3, 18, 14), '#fff0c2', 0, 0, 0, 0, 0, 0, 1, .85, 1).ring(trim, .295, .028, 0, .02, 0, 1.57).ring('#ffd98a', .25, .016, 0, .15, 0, 1.57).ring('#ffd98a', .25, .016, 0, -.12, 0, 1.57).ball(P.coral, .05, 0, .26, 0).mesh()); g.body.add(g.bag);
    g.grip = [[-.275, 1.11, -.84], [.275, 1.11, -.84]]; g.screenAt = [V(0, 1.21, -.93), -.62, .4];
  } else {
    b.soft(col, 1, .52, 1.25, .2, 0, .84 + lift, -1.45).soft(trim, .24, .06, 1.2, .03, 0, 1.1 + lift, -1.45).eyes(.27, .92 + lift, -2.08, .15).soft(P.dark, .86, .34, .34, .12, 0, 1.02 + lift, -.82).tube(P.dark, .04, [0, 1, -.95], [0, 1.2, -.7]).tube(P.steel, .05, [.4, 1 + lift, -1.6], [.44, 1.42 + lift, -1.55], .07).soft(P.dark, .74, .13, .95, .06, 0, .42 + lift, -.45);
    b.soft(trim, .64, .16, .56, .08, 0, .84, .22).soft(trim, .64, .62, .16, .08, 0, 1.15, .5, .12).box(P.steel, .5, .14, .5, 0, .42 + lift, z + .45); g.pipe = V(.45, 1.48 + lift, -1.54);
    if (d.hover) { jet(-.62, -1.5, .26); jet(.62, -1.5, .26); jet(-.62, .3, .3); jet(.62, .3, .3); for (const s of [-1, 1]) { b.soft(trim, .24, .3, 1.9, .11, s * .64, .55 + lift, -.55); if (mi > 4) b.cone(P.coral, .2, .5, s * .64, .62 + lift, .75, 1.57).tube(P.steel, .05, [s * .5, 1.2, .6], [s * .8, 1.9, .9]).ball(P.sun, .1, s * .8, 1.95, .9); } } else for (const s of [-1, 1]) { wheel(s * .66, .32, -1.55, .32, .24); wheel(s * .74, .5, .35, .5, .32); b.soft(col, .36, .12, .95, .05, s * .74, 1.06, .32); }
    g.wheel = new T.Group(); g.wheel.add(new Model().ring(P.ink, .2, .028).box(trim, .36, .045, .03).box(trim, .045, .2, .03, 0, -.1).mesh(false)); g.wheel.position.set(0, 1.24, -.66); g.wheel.rotation.x = -.8; g.body.add(g.wheel);
    g.bag = new T.Group(); g.bag.position.set(0, 1, 1.05); g.bag.add(new Model().soft('#fff0c2', .95, .85, .8, .26).ring(trim, .5, .035, 0, .05, 0, 1.57, 0, 0, 1.05, .95, 1).mesh()); g.body.add(g.bag); g.grip = [[-.19, 1.27, -.68], [.19, 1.27, -.68]]; g.screenAt = [V(.0, 1.53, -1), -.36, .44];
  }
  g.body.add(b.mesh()); spinner(g.body, ride ? -mid * .3 : -mid * .32, ride ? .3 : .17); spinner(g.body, ride ? mid * .3 : mid * .32, ride ? .3 : .17);
  const [sp, tilt, sw] = g.screenAt, sc = g.screen = new T.Group(); sc.position.copy(sp); sc.rotation.x = tilt; sc.add(new Model().soft('#ffffff', sw + .06, sw * .62 + .06, .05, .024, 0, 0, -.03).box(trim, sw * .3, .03, .03, 0, sw * .31 + .04, -.03).tube(P.steel, .02, [0, -.08, -.04], [0, -.3, .02]).mesh(false)); sc.face = new T.Mesh(new T.PlaneGeometry(sw, sw * .625), null); sc.add(sc.face); g.body.add(sc);
  g.traverse(o => o.frustumCulled = false); return g;
}

/* ---------- the gardener ---------- */
export function makeGardener(shirt = P.sun) {
  const g = new T.Group(), jeans = '#3d6bff'; g.hip = new T.Group(); g.add(g.hip);
  g.torso = new T.Group(); g.hip.add(g.torso); g.torso.add(new Model().soft(jeans, .4, .34, .28, .12, 0, .06).soft(shirt, .4, .42, .27, .13, 0, .32).soft(jeans, .28, .24, .04, .02, 0, .3, -.135).ball(P.sun, .024, -.1, .39, -.16).ball(P.sun, .024, .1, .39, -.16).box(jeans, .05, .24, .04, -.13, .45, -.11, -.35).box(jeans, .05, .24, .04, .13, .45, -.11, -.35).mesh());
  g.head = new T.Group(); g.head.position.y = .7; g.hip.add(g.head); g.head.add(new Model().ball('#ffc99a', .25, 0, .1, 0, 0, 0, 0, 1.05, 1, 1).eyes(.095, .1, -.215, .055).ball('#ff9a9a', .045, -.17, .02, -.185, 0, 0, 0, 1, .7, .4).ball('#ff9a9a', .045, .17, .02, -.185, 0, 0, 0, 1, .7, .4).ball('#ffb585', .04, 0, .05, -.26).lathe('#ffe27a', [[0, .24], [.2, .22], [.27, .04], [.5, -.02], [.5, -.05], [0, -.05]], 0, .2).ring(P.coral, .265, .032, 0, .23, 0, 1.57).mesh());
  g.leg = [-1, 1].map(s => { const h = new T.Group(); h.position.set(s * .115, .02, 0); h.add(new Model().tube(jeans, .115, [0, .02, 0], [0, -.4, 0], .1).ball(jeans, .108, 0, -.41, 0).mesh()); const k = new T.Group(); k.position.y = -.41; h.add(k); k.add(new Model().tube(jeans, .1, [0, 0, 0], [0, -.2, 0], .115).cyl('#6f93ff', .125, .125, .06, 0, -.2).tube('#ff4757', .1, [0, -.2, 0], [0, -.36, 0], .1).mesh()); const f = new T.Group(); f.position.y = -.36; k.add(f); f.add(new Model().soft('#ff4757', .19, .15, .34, .07, 0, -.01, -.07).soft('#ffffff', .2, .06, .36, .028, 0, -.075, -.07).mesh()); g.hip.add(h); return { h, k, f }; });
  g.arms = new T.Group(); g.add(g.arms); g.arm = (grip, y, z, sh) => { while (g.arms.children.length) { const c = g.arms.children[0]; c.geometry.dispose(); g.arms.remove(c); } const m = new Model(); grip.forEach((q, i) => { const s = i ? 1 : -1, a = [s * .22, y + sh, z], e = [s * .36, (a[1] + q[1]) / 2 - .13, (a[2] + q[2]) / 2 + .06]; m.tube(shirt, .075, a, e, .07).ball(shirt, .075, ...e).tube(shirt, .07, e, [q[0], q[1] - .01, q[2] + .07], .055).ball('#ffffff', .068, q[0], q[1] + .01, q[2], 0, 0, 0, 1.15, .95, 1.1).cyl('#ffffff', .062, .062, .05, q[0] + s * .012, q[1] - .015, q[2] + .07, 1.35); }); g.arms.add(m.mesh()); };
  g.pose = (rig, phase, speed, back = .2) => { // walk, or sit and steer
    const ride = rig.info.ride, key = rig.info.name; if (g.key !== key) { g.key = key; g.arm(rig.grip, ride ? .93 : .86, back + (ride ? .0 : .02), ride ? .42 : .42); }
    g.hip.position.set(0, ride ? .95 : .86 + Math.abs(Math.sin(phase)) * .03 * Math.min(1, speed), back); g.torso.rotation.x = ride ? 0 : -.1 - .1 * Math.min(1, speed / 6); g.torso.rotation.z = ride ? 0 : Math.sin(phase) * .05 * Math.min(1, speed);
    g.leg.forEach((l, i) => { const p = phase + (i ? Math.PI : 0), a = Math.min(1, speed / 1.6) * Math.min(1.12, .62 + speed * .07); if (ride) { l.h.rotation.set(1.36, 0, i ? -.16 : .16); l.k.rotation.x = -1.0 + Math.sin(phase * .5 + i * 3) * .03; l.f.rotation.x = -.3; } else { const th = Math.sin(p) * .62 * a, kn = (.1 + 1.15 * Math.max(0, Math.cos(p - .35))) * a; l.h.rotation.set(th + .06 * a, 0, 0); l.k.rotation.x = -kn; l.f.rotation.x = Math.max(-.5, Math.min(.5, kn * .55 - th * .8)); } });
  };
  g.traverse(o => o.frustumCulled = false); return g;
}

export const ROBOT = [P.sky, P.orange, '#b45bff', P.pink, P.turq, P.lime];
export function makeRobot(i) { const g = new T.Group(); g.body = new T.Group(); g.add(g.body); const m = new Model().cyl(P.ink, .43, .47, .15, 0, .13).ring('#ffffff', .45, .035, 0, .2, 0, 1.57).half(ROBOT[i], .43, 0, .2, 0, 0, 0, 0, 1, .82, 1).soft('#2b1a55', .52, .24, .14, .06, 0, .36, -.33, .2).tube(P.steel, .014, [.12, .5, .1], [.16, .78, .12]).ball(P.coral, .06, .16, .8, .12).cyl(P.sun, .1, .1, .05, -.12, .55, .12); for (const s of [-1, 1]) m.ball('#7dfcff', .06, s * .12, .37, -.41, 0, 0, 0, 1, 1.4, .5).ball(P.pink, .035, s * .22, .3, -.39, 0, 0, 0, 1.2, .8, .5); m.add(new T.TorusGeometry(.05, .013, 5, 9, 3.14), '#7dfcff', 0, .31, -.41, .2, 0, 3.14); g.body.add(m.mesh()); return g; }
export { ramp };
