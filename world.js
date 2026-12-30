// The planet: its shape, the grass map, the grass itself, ground and sky.
import * as T from './three.module.min.js';

export const R = 60;            // planet radius in metres
export const N = 240;           // grass cells along one cube face
export const C = 16;            // cells along one chunk
const NC = N / C, HALF_PI = Math.PI / 2;
export const TOTAL_CELLS = 6 * N * N;
export const MEADOW = 255, LONG = 235, GOLD = 215, CLOVER = 195; // what grows in a cell

let seed = 7;
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const V = (x, y, z) => new T.Vector3(x, y, z);
const lin = h => { const c = new T.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
export const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

/* ---------- places ---------- */
const at = (lat, lon) => { lat *= Math.PI / 180; lon *= Math.PI / 180; return V(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)); };
export const pads = [at(28, 20), at(-28, 200), at(20, 112), at(-22, 292)].map(dir => ({ dir }));
export const cottage = { dir: at(58, 62) }, windmill = { dir: at(-8, 70) }, lighthouse = { dir: at(48, 250) }, bigShroom = { dir: at(-62, 60) };
export const ponds = [[2, 40, 7], [4, 48.5, 4.5], [55, 160, 9], [-45, 130, 6], [-10, 245, 10], [-3, 254, 6], [60, 295, 5.5], [-60, 320, 7], [12, 335, 6]].map(([a, o, r]) => ({ dir: at(a, o), rad: r }));
export const dist = (a, b) => R * Math.acos(Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y + a.z * b.z)));

const flat = [...pads.map(d => [d.dir, 7]), [cottage.dir, 6], [windmill.dir, 4], [lighthouse.dir, 4]];
function baseH(d) { return .42 * (Math.sin(3 * d.x + 1.2) + Math.sin(3.7 * d.y + .5) + Math.sin(3.3 * d.z + 2.1) + .5 * Math.sin(5 * d.x + 4 * d.y) + .5 * Math.sin(6 * d.z - 3 * d.x)); }
flat.forEach(f => f.push(baseH(f[0])));
ponds.forEach(p => p.level = baseH(p.dir) - .15);
{ const [a, b, , , c, d] = ponds; a.level = b.level = Math.min(a.level, b.level); c.level = d.level = Math.min(c.level, d.level); }
export function height(d) {
  let h = baseH(d);
  for (const f of flat) { const e = d.x * f[0].x + d.y * f[0].y + d.z * f[0].z; if (e > .96) h += (f[2] - h) * smooth(f[1] + 6, f[1], dist(d, f[0])); }
  for (const p of ponds) {
    if (d.x * p.dir.x + d.y * p.dir.y + d.z * p.dir.z < .95) continue;
    const e = dist(d, p.dir) - p.rad; if (e > 4) continue;
    h += (p.level + Math.max(-1.2, Math.min(.3, e * .25)) - h) * smooth(4, 0, e);
  }
  return h;
}
export function waterLevel(d) { for (const p of ponds) if (dist(d, p.dir) < p.rad) return p.level; return -99; }

/* ---------- cells ---------- */
export const cellDir = new Float32Array(TOTAL_CELLS * 3);
const axis = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
export function faceDir(f, u, v, out = [0, 0, 0]) { // u, v in 0..1
  const k = axis[f >> 1], a = Math.tan((u - .5) * HALF_PI), b = Math.tan((v - .5) * HALF_PI), l = 1 / Math.hypot(1, a, b);
  out[k[0]] = f & 1 ? -l : l; out[k[1]] = a * l; out[k[2]] = b * l; return out;
}
export function cellAt(x, y, z) {
  const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); let f, s, t;
  if (a >= b && a >= c) { f = x > 0 ? 0 : 1; s = y / a; t = z / a; } else if (b >= c) { f = y > 0 ? 2 : 3; s = z / b; t = x / b; } else { f = z > 0 ? 4 : 5; s = x / c; t = y / c; }
  const i = Math.min(N - 1, (Math.atan(s) / HALF_PI + .5) * N | 0), j = Math.min(N - 1, (Math.atan(t) / HALF_PI + .5) * N | 0);
  return (f * N + j) * N + i;
}
export const chunkOf = c => { const f = c / (N * N) | 0, r = c - f * N * N, j = r / N | 0, i = r - j * N; return (f * NC + (j / C | 0)) * NC + (i / C | 0); };
export const CHUNKS = 6 * NC * NC;
export const chunkLeft = new Int32Array(CHUNKS), chunkDir = new Float32Array(CHUNKS * 3);
// R cut, G stripe shade, B what grows here (0 = nothing), A meadow colour
export const mask = new Uint8Array(TOTAL_CELLS * 4);
export const world = { total: 0, left: 0, dirty: new Set(), golds: [] };

export const solids = [];       // things to bump into {dir, rad}
const spots = [];               // positions already used
export const free = (d, gap) => !spots.some(s => dist(s[0], d) < s[1] + gap);
function disc(dir, rad, fn) { const s = .14, n = Math.ceil(rad / s), [a, b] = basis(dir); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= n * n) fn(cellAt(dir.x + (a.x * i + b.x * j) * s / R, dir.y + (a.y * i + b.y * j) * s / R, dir.z + (a.z * i + b.z * j) * s / R), i * s, j * s); }
const clear = (dir, rad) => disc(dir, rad, c => mask[c * 4 + 2] = 0);
export function basis(d) { const a = new T.Vector3().crossVectors(Math.abs(d.y) < .9 ? V(0, 1, 0) : V(1, 0, 0), d).normalize(); return [a, new T.Vector3().crossVectors(d, a)]; }
export const randDir = () => { const z = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - z * z); return V(q * Math.cos(a), z, q * Math.sin(a)); };
export const steps = [], lamps = [];

{ // lay out the planet
  const o = [0, 0, 0];
  for (let f = 0, c = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, c++) {
    faceDir(f, (i + .5) / N, (j + .5) / N, o); cellDir[c * 3] = o[0]; cellDir[c * 3 + 1] = o[1]; cellDir[c * 3 + 2] = o[2];
    const [x, y, z] = o, n = Math.sin(4.1 * x + 2 * Math.sin(3 * y)) + Math.sin(4.7 * y + 1.6 * Math.sin(4 * z) + 1) + Math.sin(4.3 * z + 2 * Math.sin(3.3 * x) + 2.4) + .35 * Math.sin(17 * x + 9 * z) * Math.sin(15 * y);
    const l = Math.sin(11 * x + 2.2 * Math.sin(7 * z)) + Math.sin(12.3 * y + 2 * Math.sin(8 * x) + 2) + Math.sin(10.7 * z + 2.1 * Math.sin(9 * y) + 4) + .5 * Math.sin(29 * x + 5) * Math.sin(31 * y) + .4 * Math.sin(33 * z);
    const k = Math.sin(9 * x + 1.9 * Math.sin(8 * y) + 3) + Math.sin(10 * y + 1.7 * Math.sin(6 * z)) + Math.sin(8.6 * z + 2 * Math.sin(7 * x) + 1);
    mask[c * 4 + 2] = l > 1.32 ? LONG : k > 1.45 ? CLOVER : MEADOW; mask[c * 4 + 3] = Math.max(0, Math.min(255, 128 + n * 62));
  }
  for (let c = 0; c < CHUNKS; c++) { const f = c / (NC * NC) | 0, r = c % (NC * NC); faceDir(f, (r % NC + .5) / NC, ((r / NC | 0) + .5) / NC, o); chunkDir.set(o, c * 3); }
  ponds.forEach(p => { clear(p.dir, p.rad + 1.1); solids.push({ dir: p.dir, rad: p.rad - .1, water: true }); spots.push([p.dir, p.rad + 3]); });
  pads.forEach(d => { clear(d.dir, 4.8); solids.push(d.solid = { dir: d.dir, rad: 2.2, on: false }); spots.push([d.dir, 12]); disc(d.dir, 12, c => { if (mask[c * 4 + 2] === LONG) mask[c * 4 + 2] = MEADOW; }); });
  const big = (p, bare, rad, keep) => { clear(p.dir, bare); solids.push({ dir: p.dir, rad }); spots.push([p.dir, keep]); };
  big(cottage, 5.6, 3.3, 8); big(windmill, 3.2, 2.2, 7); big(lighthouse, 3, 2, 7); big(bigShroom, 1.6, .9, 6);
  // footpaths joining the landmarks double as a way to find your bearings
  const walk = (a, b) => { const L = dist(a, b), p = V(), side = new T.Vector3().crossVectors(a, b).normalize(); let k = 0; for (let s = 3; s < L - 3; s += .5) { const t = s / L, A = L / R; p.copy(a).multiplyScalar(Math.sin((1 - t) * A)).addScaledVector(b, Math.sin(t * A)).normalize().addScaledVector(side, Math.sin(s * .16) * 1.6 * Math.sin(t * Math.PI) / R).normalize(); if (ponds.some(q => dist(p, q.dir) < q.rad + 1)) continue; clear(p, .62); if (s % 4 < .5) spots.push([p.clone(), 1.8]); if (s > 5 && s < L - 5 && k++ % 3 === 0) steps.push({ dir: p.clone().addScaledVector(side, (rnd() - .5) * .5 / R).normalize(), s: .8 + rnd() * .5, a: rnd() * 6 }); if (k % 34 === 8) { const d = p.clone().addScaledVector(side, 1.05 / R).normalize(); if (lamps.every(l => dist(l.dir, d) > 6)) { lamps.push({ dir: d, s: 1, a: 0 }); clear(d, .3); solids.push({ dir: d, rad: .12 }); spots.push([d, 1.2]); } } } };
  walk(pads[0].dir, cottage.dir); walk(cottage.dir, pads[2].dir); walk(pads[2].dir, windmill.dir); walk(pads[0].dir, lighthouse.dir); walk(lighthouse.dir, pads[3].dir); walk(pads[1].dir, bigShroom.dir);
}
export const scenery = { round: [], cherry: [], puff: [], pine: [], amber: [], rock: [], stack: [], sleepy: [], stump: [], bush: [], shroom: [] };
{
  const place = (kind, n, bare, rad, gap, lo = .75, hi = 1.35) => { for (let i = 0, tries = 0; i < n && tries < 5000; tries++) { const d = randDir(); if (!free(d, gap)) continue; const s = lo + rnd() * (hi - lo); scenery[kind].push({ dir: d, s, a: rnd() * 6.283 }); spots.push([d, gap]); clear(d, bare * s); solids.push({ dir: d, rad: rad * s, kind }); i++; } };
  place('round', 40, .5, .36, 2.5); place('cherry', 26, .5, .36, 2.5); place('puff', 22, .5, .34, 2.4); place('amber', 18, .5, .36, 2.5); place('pine', 38, .5, .38, 2.2);
  place('rock', 40, .95, .85, 2, .7, 1.5); place('stack', 18, .8, .7, 1.8, .8, 1.3); place('sleepy', 9, 1.15, 1.05, 2.3, .9, 1.3); place('stump', 20, .62, .5, 1.6); place('bush', 34, .72, .6, 1.7, .8, 1.3); place('shroom', 44, .35, .22, 1.2);
}
{ // little patches of golden grass, one of them close to where you start
  const gold = (d, r) => { world.golds.push({ dir: d, r }); const w = rnd() * 6; disc(d, r * 1.25, (c, x, y) => { const a = Math.atan2(y, x); if (mask[c * 4 + 2] && Math.hypot(x, y) < r * (1 + .2 * Math.sin(a * 3 + w))) mask[c * 4 + 2] = GOLD; }); };
  const s = pads[0].dir, [a, b] = basis(s); for (let k = 0; k < 40 && !world.golds.length; k++) { const t = 3.9 + k * .37, d = s.clone().addScaledVector(a, Math.cos(t) * 15 / R).addScaledVector(b, Math.sin(t) * 15 / R).normalize(); if (free(d, 1.5) || dist(d, s) > 13 && spots.every(q => q[0] === s || dist(q[0], d) > q[1] + .8)) gold(d, 1.1); }
  for (let i = 0, t = 0; i < 74 && t < 5000; t++) { const d = randDir(); if (spots.some(q => dist(q[0], d) < q[1] * .6 + .8) || world.golds.some(g => dist(g.dir, d) < 13)) continue; gold(d, .6 + rnd() * .85); i++; }
}
for (let c = 0; c < TOTAL_CELLS; c++) if (mask[c * 4 + 2]) { world.total++; chunkLeft[chunkOf(c)]++; }
world.left = world.total;
const chunkFull = chunkLeft.slice();

export function cut(c, stripe) { // what was cut here, or 0
  const m = c * 4, kind = mask[m + 2]; if (!kind || mask[m]) return 0;
  mask[m] = 255; mask[m + 1] = stripe; chunkLeft[chunkOf(c)]--; world.left--; world.dirty.add(c / (N * N) | 0); return kind;
}
export const standing = c => mask[c * 4] ? 0 : mask[c * 4 + 2];
const plain = c => ((c % N / 5 | 0) & 1) ? 205 : 50;
export function regrow() { for (let c = 0; c < TOTAL_CELLS; c++) mask[c * 4] = 0; chunkLeft.set(chunkFull); world.left = world.total; for (let f = 0; f < 6; f++) world.dirty.add(f); }
export const BYTES = TOTAL_CELLS / 8;
export function bits(from = 0, len = BYTES) { const o = new Uint8Array(len); for (let b = 0; b < len; b++) { let v = 0, m = (from + b) * 32; for (let k = 0; k < 8; k++, m += 4) if (mask[m]) v |= 1 << k; o[b] = v; } return o; }
export function mergeBits(a, from = 0) { for (let b = 0; b < a.length && from + b < BYTES; b++) if (a[b]) for (let k = 0; k < 8; k++) if (a[b] >> k & 1) { const c = (from + b) * 8 + k; cut(c, plain(c)); } }
export function nearestTall(d, skip) { // cell index, or -1
  let best = -1, bs = -9; for (let c = 0, k = 0; c < CHUNKS; c++, k += 3) if (chunkLeft[c] > 0 && !(skip && skip.has(c))) { const s = chunkDir[k] * d.x + chunkDir[k + 1] * d.y + chunkDir[k + 2] * d.z; if (s > bs) { bs = s; best = c; } }
  return best < 0 ? (skip ? nearestTall(d) : -1) : tallInChunk(best, d);
}
export function tallInChunk(ch, d, fwd) {
  if (!chunkLeft[ch]) return -1; const f = ch / (NC * NC) | 0, r = ch % (NC * NC), i0 = r % NC * C, j0 = (r / NC | 0) * C; let best = -1, bs = -9;
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const c = (f * N + j0 + j) * N + i0 + i; if (mask[c * 4] || !mask[c * 4 + 2]) continue; const x = cellDir[c * 3], y = cellDir[c * 3 + 1], z = cellDir[c * 3 + 2]; let s = x * d.x + y * d.y + z * d.z; if (fwd) s = -Math.sqrt(Math.max(0, 2 - 2 * s)) + .5 * ((x - d.x) * fwd.x + (y - d.y) * fwd.y + (z - d.z) * fwd.z); if (s > bs) { bs = s; best = c; } }
  return best;
}

/* ---------- shaders ---------- */
export const tex = new T.DataArrayTexture(mask, N, N, 6);
tex.format = T.RGBAFormat; tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
export const U = { uMask: { value: tex }, uT: { value: 0 }, uPush: { value: V4() }, uFeet: { value: V4() }, uSun: { value: V(0, 1, 0) }, uEye: { value: V(0, 0, 0) }, uShake: { value: V4() } };
function V4() { return new T.Vector4(0, 0, 0, 1); }
export function uploadMask(r) { // only send the faces that changed
  if (!world.dirty.size) return; const p = r.properties.get(tex); if (!p.__webglTexture) return; const gl = r.getContext();
  r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D_ARRAY, p.__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const f of world.dirty) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, f, N, N, 1, gl.RGBA, gl.UNSIGNED_BYTE, mask, f * N * N * 4);
  world.dirty.clear();
}
export const LAWN = `
vec4 lawn(vec3 d){vec3 a=abs(d);float L;vec2 t;
 if(a.x>=a.y&&a.x>=a.z){L=d.x>0.?0.:1.;t=d.yz/a.x;}else if(a.y>=a.z){L=d.y>0.?2.:3.;t=d.zx/a.y;}else{L=d.z>0.?4.:5.;t=d.xy/a.z;}
 return textureLod(uMask,vec3(atan(t)*.63661977+.5,L),0.);}`;
export const TINT = `
vec3 z3(float z,vec3 a,vec3 b,vec3 c){return z<.56?mix(a,b,smoothstep(.24,.44,z)):mix(b,c,smoothstep(.72,.84,z));}
vec3 tallLow(float z,float k){vec3 c=z3(z,${lin('#06965f')},${lin('#22a428')},${lin('#a23fd0')});
 if(k<.8)return mix(c,${lin('#0a9a4c')},.7);if(k<.88)return ${lin('#f08a00')};if(k<.96)return mix(c,${lin('#046a8c')},.72);return c;}
vec3 tallTip(float z,float k){vec3 c=z3(z,${lin('#43f59a')},${lin('#b4f83c')},${lin('#ff9fe6')});
 if(k<.8)return mix(c,${lin('#7df27c')},.6);if(k<.88)return ${lin('#ffee52')};if(k<.96)return mix(c,${lin('#5ff5d8')},.55);return c;}
vec3 mown(float z,float s){vec3 a=z3(z,${lin('#5df59c')},${lin('#b9f64a')},${lin('#ffbdee')});return a*mix(vec3(.55,.74,.62),vec3(1.),smoothstep(.3,.7,s));}
float gust(vec3 p){float a=sin(dot(p,vec3(.24,.15,.2))-uT*1.25+1.6*sin(dot(p,vec3(-.12,.2,.1))+uT*.3));float b=sin(dot(p,vec3(-.31,.44,.27))+uT*1.6);return smoothstep(.05,.95,a*.72+b*.3);}
float shade(vec3 p){float a=sin(dot(p,vec3(.09,.05,.07))+uT*.09)+sin(dot(p,vec3(-.06,.1,.08))-uT*.07+2.)+.5*sin(dot(p,vec3(.2,-.13,.17))+uT*.1);return 1.-.3*smoothstep(.75,1.15,a);}
`;
function patch(m, fn, key) { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); fn(s); }; m.customProgramCacheKey = () => key; return m; }

export function makeGround() {
  const g = new T.Group(), M = 84, mat = patch(new T.MeshLambertMaterial(), s => {
    s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
    s.fragmentShader = 'varying vec3 vP;uniform sampler2DArray uMask;uniform float uT;uniform vec3 uEye;\n' + LAWN + TINT + s.fragmentShader.replace('#include <color_fragment>', `
      vec4 m=lawn(vP);
      float n=sin(vP.x*3.1+sin(vP.y*2.3)*2.)*sin(vP.y*3.7+sin(vP.z*2.9)*2.)*sin(vP.z*3.3+1.);
      float n2=sin(vP.x*13.+vP.z*7.)*sin(vP.y*15.-vP.x*6.)*sin(vP.z*14.);
      float k=m.b>.5?m.b:1.;
      vec3 tall=mix(tallLow(m.a,k),tallTip(m.a,k),.16+.1*n+.18*gust(vP)+.5*smoothstep(35.,90.,length(vP-uEye)));
      vec3 low=mown(m.a,m.g)*(1.+.05*n+.06*n2*(1.-smoothstep(12.,45.,length(vP-uEye))));
      vec3 dirt=mix(${lin('#f0a45c')},${lin('#ffd596')},smoothstep(-.1,.1,.5*n+.4*n2*(1.-smoothstep(12.,45.,length(vP-uEye))))*.6+.3);
      float e=smoothstep(.42,.5,m.b);dirt*=mix(1.,.8,smoothstep(.12,.42,m.b)*(1.-e));
      diffuseColor.rgb=mix(dirt,mix(tall,low,smoothstep(.4,.6,m.r)),e)*shade(vP);`);
  }, 'ground');
  const o = [0, 0, 0], d = V(), q = V(), pt = (dir, out) => out.copy(dir).multiplyScalar(R + height(dir));
  for (let f = 0; f < 6; f++) {
    const p = [], nn = [], idx = [], a = V(), b = V(), c = V();
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      faceDir(f, i / M, j / M, o); d.set(...o); pt(d, a); p.push(a.x, a.y, a.z);
      const [s, t] = basis(d); pt(q.copy(d).addScaledVector(s, .01).normalize(), b).sub(a); pt(q.copy(d).addScaledVector(t, .01).normalize(), c).sub(a); b.cross(c).normalize(); if (b.dot(d) < 0) b.negate(); nn.push(b.x, b.y, b.z);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * (M + 1) + i, l = k + M + 1; f & 1 ? idx.push(k, l, k + 1, k + 1, l, l + 1) : idx.push(k, k + 1, l, k + 1, l + 1, l); }
    const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(p, 3)); e.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); e.setIndex(idx); e.computeBoundingSphere();
    const m = new T.Mesh(e, mat); m.receiveShadow = true; g.add(m);
  }
  const wm = patch(new T.MeshLambertMaterial({ color: '#16b8f0', side: T.DoubleSide }), s => {
    s.vertexShader = 'attribute float aR;varying float vR;varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vR=aR;');
    s.fragmentShader = 'varying float vR;varying vec3 vP;uniform float uT;\n' + s.fragmentShader.replace('#include <color_fragment>', `float w=sin(vP.x*2.2+uT*.9+sin(vP.z*1.7+uT*.6))*sin(vP.y*2.6-uT*.7+sin(vP.x*1.9));
      vec3 c=mix(${lin('#38dcf5')},${lin('#0f8fe6')},smoothstep(2.4,2.5,vR+w*.25));c=mix(c,vec3(1.),step(.72,w)*.85);
      float f=vR-.18*sin(uT*1.3+vP.x*2.+vP.y*3.);c=mix(c,vec3(1.),(1.-step(.34,f))+(step(.62,f)-step(.74,f))*.6);diffuseColor.rgb=c;`);
  }, 'water');
  for (const p of ponds) {
    const [s, t] = basis(p.dir), v = [], rr = [], ix = [], rings = 10, seg = 44;
    for (let r = 0; r <= rings; r++) for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832, l = (p.rad + 1.3) * r / rings, w = l / R; d.copy(p.dir).multiplyScalar(Math.cos(w)).addScaledVector(s, Math.sin(w) * Math.cos(a)).addScaledVector(t, Math.sin(w) * Math.sin(a)); rr.push(p.rad + .1 - l); v.push(...d.multiplyScalar(R + p.level).toArray()); }
    for (let r = 0; r < rings; r++) for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + (k + 1) % seg; ix.push(a, a + seg, b, b, a + seg, b + seg); }
    const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(v, 3)); e.setAttribute('aR', new T.Float32BufferAttribute(rr, 1)); e.setAttribute('normal', new T.Float32BufferAttribute(v.map(x => x / R), 3)); e.setIndex(ix); g.add(new T.Mesh(e, wm));
  }
  return g;
}

/* ---------- grass: built in patches round the player ---------- */
const head = `
attribute vec3 iPos;attribute vec4 iRnd;attribute vec4 iCell;attribute vec2 aT;
uniform highp sampler2DArray uMask;uniform float uT;uniform vec4 uPush;uniform vec4 uFeet;uniform vec3 uSun;uniform vec3 uEye;
varying vec3 vCol;
vec3 gUp,gA,gB,gW;vec4 gM;float gK,gG,gC;
`;
// aT.x runs 0 at the root to 1 at the tip; aT.y is a part number for flowers
const normalPart = `gUp=normalize(iPos);gM=texelFetch(uMask,ivec3(iCell.xyz),0);gK=gM.b;gC=step(.5,gM.r);
 vec3 rf=abs(gUp.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.);vec3 e1=normalize(cross(rf,gUp)),e2=cross(gUp,e1);
 float ca=cos(iRnd.x),sa=sin(iRnd.x);gA=e1*ca+e2*sa;gB=e2*ca-e1*sa;gG=gust(iPos);
 vec3 wd=cross(gUp,vec3(.36,.86,.36));gW=wd/max(length(wd),.15);
 vec3 objectNormal=normalize(gUp+(gA*position.x+gB*position.z)*1.9+gW*gG*aT.x*.5);`;
const sway = `
 vec3 aw=iPos-uPush.xyz;float near=1.-smoothstep(uPush.w*.8,uPush.w*1.12,length(aw));vec3 af=iPos-uFeet.xyz;float nf=1.-smoothstep(uFeet.w*.5,uFeet.w,length(af));
 float flut=sin(uT*(2.6+iRnd.z)+iRnd.w*6.283+dot(iPos,vec3(.9,.7,.8)))*.5+.5*sin(uT*4.7+iRnd.z*9.);
 float bend=(.16+.62*gG+.1*flut)*(1.-gC);
 float isLong=step(.9,gK)*step(gK,.96),isGold=step(.8,gK)*step(gK,.88),isClov=step(gK,.8);`;
function bladeMat(kind) {
  const m = patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), s => {
    s.vertexShader = head + TINT + s.vertexShader.replace('#include <beginnormal_vertex>', normalPart).replace('#include <begin_vertex>', sway + (kind ? `
      float k=(1.-gC)*(1.-near)*(1.-nf);float fade=smoothstep(21.,15.,length(iPos-uEye));
      float H=(isLong>.5?1.12+.42*iRnd.y:isClov>.5?.24+.14*iRnd.y:isGold>.5?.98+.3*iRnd.y:.46+.3*iRnd.y)*k;
      float y=aT.x;vec2 q=position.xz;float puff=aT.y;
      ${kind === 2 ? `float wide=isLong>.5?.62:isClov>.5?1.05:.8;float tallq=isLong>.5?3.4:1.;q*=puff>.5?wide:1.;float yy=puff>.5?H+position.y*wide*tallq+(isLong>.5?.0:.02):position.y*H;` : `float yy=puff>.5?H+position.y:position.y*H;`}
      float b2=bend*.8;vec3 transformed=iPos+(gA*q.x+gB*q.y)*step(.01,k)*fade+gUp*yy*(1.-b2*b2*.3)*step(.01,k)*fade+gW*b2*H*(puff>.5?1.:y*y);
      if(k<.01||fade<.01)transformed=iPos-gUp;
      float r=iRnd.w;
      ${kind === 2 ? `vec3 pc=isLong>.5?(r<.5?${lin('#ffd9f2')}:${lin('#fff1b0')}):isClov>.5?(r<.55?${lin('#ff6fc0')}:${lin('#ffffff')}):isGold>.5?${lin('#fff07a')}:(r<.5?${lin('#7f8cff')}:${lin('#ffffff')});vCol=puff<.5?tallLow(gM.a,gK)*1.25:pc*(.8+.3*clamp(position.y*5.+.5,0.,1.));`
      : `vec3 pc=r<.2?${lin('#ffffff')}:r<.4?${lin('#ff3d6e')}:r<.58?${lin('#ff9a1f')}:r<.76?${lin('#8f5bff')}:r<.9?${lin('#23c8ff')}:${lin('#ffe63d')};vCol=puff<.5?tallLow(gM.a,gK)*1.25:puff<1.5?pc*(.86+.14*y):(r>.9||r<.2?${lin('#ffb300')}:${lin('#ffe75a')});`}
      vCol*=shade(iPos);` : `
      float z=gM.a,y=aT.x;
      float tall=isLong>.5?1.02+.5*iRnd.y:isClov>.5?.2+.12*iRnd.y:isGold>.5?.82+.3*iRnd.y:.4+.3*iRnd.y;
      float far=iCell.w>.5?smoothstep(16.,10.5,length(iPos-uEye)):1.;
      float h=mix(tall,.085+.05*iRnd.y,gC)*mix(1.,.16,near*(1.-gC))*mix(1.,.2,nf*(1.-gC))*far;
      float wide=(isLong>.5?1.35:isClov>.5?2.:1.15)*mix(1.,.9,gC)*(far>.02?1.:0.);
      float b=bend*(isLong>.5?.8:isClov>.5?.5:1.)+.1*y;
      vec3 transformed=iPos+(gA*position.x+gB*position.z)*wide+gUp*y*h*(1.-.34*b*b)+gW*b*h*y*y;
      if(gC<.5){transformed+=normalize(aw+gUp*.01)*near*y*.32+normalize(af+gUp*.01)*nf*y*.3;}
      vec3 lo=tallLow(z,gK),tp=tallTip(z,gK)*(.86+.3*iRnd.w);vec3 c=mix(lo*.72,tp,pow(y,1.15));
      vec3 vd=normalize(iPos-uEye);float thru=pow(max(dot(vd,uSun),0.),3.)*y;
      c+=tp*(gG*y*y*.42+thru*.55);if(isGold>.5)c+=vec3(.5,.36,.02)*y*(.45+.55*sin(uT*3.+iRnd.z*20.));
      vCol=mix(c,mown(z,gM.g)*mix(.86,1.12,y),gC)*shade(iPos);`));
    s.fragmentShader = 'varying vec3 vCol;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=vCol;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
  }, 'blade' + kind); return m;
}
function tuftGeo(blades, segs, half) { // curved, tapering blades leaning out from the middle
  const p = [], ix = [], t = [];
  for (let b = 0; b < blades; b++) {
    const a = b / blades * 6.283 + rnd() * .8, r = .03 + rnd() * .19, x = Math.cos(a) * r, z = Math.sin(a) * r, w = a + 1.57 + (rnd() - .5) * 1.4, wx = Math.cos(w) * half, wz = Math.sin(w) * half, l = .07 + rnd() * .17, H = .62 + rnd() * .38, k = p.length / 3;
    for (let s = 0; s < segs; s++) { const y = s / segs, g = (1 - y * y * .75) * (s ? 1 : .72), o = l * y * y; for (const e of [-1, 1]) { p.push(x + wx * g * e + Math.cos(a) * o, y * H, z + wz * g * e + Math.sin(a) * o); t.push(y * H, 0); } }
    p.push(x + Math.cos(a) * l, H, z + Math.sin(a) * l); t.push(H, 0);
    for (let s = 0; s < segs; s++) { const q = k + s * 2; s < segs - 1 ? ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) : ix.push(q, q + 1, q + 2); }
  }
  return [p, ix, t];
}
const stalk = () => [[-.011, 0, 0, .011, 0, 0, .006, 1, 0, -.006, 1, 0], [0, 1, 2, 0, 2, 3], [0, 0, 0, 0, 1, 0, 1, 0]];
function flowerGeo() { // five round petals, slightly cupped
  const [p, ix, t] = stalk(); for (let k = 0; k < 5; k++) { const a = k * 1.2566, b = p.length / 3, c = (q, r, y) => { p.push(Math.cos(a + q) * r, y, Math.sin(a + q) * r); t.push(r > .05 ? 1 : 0, 1); }; c(0, .012, 0); c(-.62, .075, .02); c(-.3, .125, .035); c(.3, .125, .035); c(.62, .075, .02); ix.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 3, b + 4); }
  const b = p.length / 3; for (let k = 0; k < 5; k++) { const a = k * 1.2566 + .6; p.push(Math.cos(a) * .04, .022, Math.sin(a) * .04); t.push(1, 2); } p.push(0, .05, 0); t.push(1, 2); for (let k = 0; k < 5; k++) ix.push(b + k, b + (k + 1) % 5, b + 5); return [p, ix, t];
}
function puffGeo() { const [p, ix, t] = stalk(), g = new T.SphereGeometry(.062, 6, 4).toNonIndexed(), q = g.attributes.position, b = p.length / 3; for (let i = 0; i < q.count; i++) { p.push(q.getX(i), q.getY(i), q.getZ(i)); t.push(1, 1); ix.push(b + i); } return [p, ix, t]; }
export class Grass {
  constructor(scene) {
    this.scene = scene; this.live = new Map(); this.pool = []; this.density = 1; this.near = 13.5; this.far = 29;
    this.geo = [tuftGeo(6, 3, .031), tuftGeo(4, 2, .05), flowerGeo(), puffGeo()].map(([p, ix, t]) => ({ position: new T.Float32BufferAttribute(p, 3), aT: new T.Float32BufferAttribute(t, 2), index: ix })); this.mats = [bladeMat(0), bladeMat(1), bladeMat(2)];
  }
  attrs(cap) { return Object.fromEntries([['iPos', 3], ['iRnd', 4], ['iCell', 4]].map(([n, s]) => [n, new T.InstancedBufferAttribute(new Float32Array(cap * s), s)])); }
  mesh(k, a, mat) { const g = new T.InstancedBufferGeometry(), b = this.geo[k]; g.setAttribute('position', b.position); g.setAttribute('aT', b.aT); g.setIndex(b.index); for (const n in a) g.setAttribute(n, a[n]); g.boundingSphere = new T.Sphere(V(0, 0, 0), 5.9); const m = new T.Mesh(g, this.mats[mat]); m.receiveShadow = mat === 0; this.scene.add(m); return m; }
  make() { const a = this.attrs(512), f = this.attrs(34), q = this.attrs(46); return { a, f, q, near: this.mesh(0, a, 0), wide: this.mesh(1, a, 0), flo: this.mesh(2, f, 1), puf: this.mesh(3, q, 2) }; }
  build(ch) {
    const e = this.pool.pop() || this.make(), f = ch / (NC * NC) | 0, r = ch % (NC * NC), i0 = r % NC * C, j0 = (r / NC | 0) * C; let s = ch * 7919 + 13; const q = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const d = V(), o = [0, 0, 0], put = (A, k, i, j, w) => { faceDir(f, (i0 + i + q()) / N, (j0 + j + q()) / N, o); d.set(...o); const h = R + height(d) - .015; A.iPos.setXYZ(k, d.x * h, d.y * h, d.z * h); A.iRnd.setXYZW(k, q() * 6.283, q(), q(), q()); A.iCell.setXYZW(k, i0 + i, j0 + j, f, w); };
    let k = 0, nf = 0, np = 0; for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const c = (f * N + j0 + j) * N + i0 + i, t = mask[c * 4 + 2]; if (!t) continue; put(e.a, k++, i, j, pass); if (pass) continue; const bed = Math.max(0, Math.sin(cellDir[c * 3] * 9 + cellDir[c * 3 + 2] * 11 + 2 * Math.sin(cellDir[c * 3 + 1] * 14))); if (t === MEADOW) { if (nf < 34 && q() < .015 + .16 * bed * bed) put(e.f, nf++, i, j, 0); else if (np < 46 && q() < .02) put(e.q, np++, i, j, 0); } else if (np < 46 && q() < (t === LONG ? .32 : t === CLOVER ? .22 : .3)) put(e.q, np++, i, j, 0); } if (!pass) e.half = k; }
    e.n = k; e.nf = nf; e.np = np; const x = chunkDir[ch * 3], y = chunkDir[ch * 3 + 1], z = chunkDir[ch * 3 + 2];
    for (const A of [e.a, e.f, e.q]) for (const n in A) A[n].needsUpdate = true; for (const m of [e.near, e.wide, e.flo, e.puf]) m.geometry.boundingSphere.center.set(x, y, z).multiplyScalar(R + .5); this.live.set(ch, e);
  }
  off(e) { e.near.visible = e.wide.visible = e.flo.visible = e.puf.visible = false; }
  update(p, budget = 3) {
    const want = Math.cos((this.far + 2) / R), drop = Math.cos((this.far + 9) / R), todo = [];
    for (const [ch, e] of this.live) {
      const s = chunkDir[ch * 3] * p.x + chunkDir[ch * 3 + 1] * p.y + chunkDir[ch * 3 + 2] * p.z; if (s < drop) { this.off(e); this.live.delete(ch); this.pool.push(e); continue; }
      const m = R * Math.acos(Math.min(1, s)), on = m < this.far + 3 && e.n > 0, close = m < this.near; e.near.visible = on && close; e.wide.visible = on && !close; e.near.geometry.instanceCount = e.half + (e.n - e.half) * this.density | 0; e.wide.geometry.instanceCount = m < this.near + 5 ? e.n : e.half;
      e.flo.visible = m < 24 && e.nf > 0; e.puf.visible = m < 24 && e.np > 0; e.flo.geometry.instanceCount = e.nf; e.puf.geometry.instanceCount = e.np;
    }
    for (let c = 0, k = 0; c < CHUNKS; c++, k += 3) { const s = chunkDir[k] * p.x + chunkDir[k + 1] * p.y + chunkDir[k + 2] * p.z; if (s > want && !this.live.has(c)) todo.push([s, c]); }
    todo.sort((a, b) => b[0] - a[0]).slice(0, budget).forEach(t => this.build(t[1]));
  }
  hide() { for (const e of this.live.values()) this.off(e); }
}

export function makeSky() {
  return new T.Mesh(new T.SphereGeometry(420, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { up: { value: V(0, 1, 0) }, sun: { value: V(1, 0, 0) }, air: { value: 1 }, uT: U.uT },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 up,sun;uniform float air,uT;
    float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    void main(){vec3 v=normalize(d);float e=dot(v,up),s=dot(up,sun),k=dot(v,sun);
     float day=smoothstep(.02,.42,s);
     vec3 hor=mix(${lin('#ffb8e4')},${lin('#a8f3ff')},day),mid=mix(${lin('#b98cff')},${lin('#45c4ff')},day),zen=mix(${lin('#4a52e0')},${lin('#1277ee')},day);
     vec3 c=mix(hor,mid,smoothstep(-.02,.26,e));c=mix(c,zen,smoothstep(.2,.85,e));c=mix(${lin('#1a1150')},c,air);
     vec3 a=normalize(cross(sun,vec3(.2,1.,.3))),b=cross(sun,a);float an=atan(dot(v,b),dot(v,a)),r=acos(clamp(k,-1.,1.));
     float ray=smoothstep(-.1,.1,sin(an*9.+uT*.12));
     c+=${lin('#ffe9a0')}*(.13*smoothstep(.62,.05,r)*ray+.12*smoothstep(.34,.33,r)+.16*smoothstep(.21,.2,r))*mix(.5,1.,air);
     c=mix(c,${lin('#fff3b8')},smoothstep(.105,.1,r));c=mix(c,${lin('#ffd84a')},smoothstep(.088,.083,r));
     vec3 g=floor(v*130.);float st=step(.9955,hs(g))*smoothstep(.45,.1,length(fract(v*130.)-.5));c+=st*max(1.-(.35+day)*air,0.);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }` }));
}
