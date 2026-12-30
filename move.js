// Getting around on a ball. p is where you are (a unit vector), f is the way you face.
import * as T from './three.module.min.js';
import { R, solids, dist } from './world.js';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (k, dt) => 1 - Math.exp(-k * dt);
const a0 = V(), m4 = new T.Matrix4(), zx = V(), rr = V();
export const right = (p, f, o = V()) => o.crossVectors(f, p);
export function square(p, f) { f.addScaledVector(p, -f.dot(p)).normalize(); return f; }
export function go(p, f, m) { const a = m / R, c = Math.cos(a), s = Math.sin(a); a0.copy(p); p.multiplyScalar(c).addScaledVector(f, s).normalize(); f.multiplyScalar(c).addScaledVector(a0, -s); square(p, f); }
export function turn(p, f, a) { right(p, f, rr); f.multiplyScalar(Math.cos(a)).addScaledVector(rr, Math.sin(a)).normalize(); }
export const bearing = (p, f, to) => { const t = a0.copy(to).addScaledVector(p, -to.dot(p)); return Math.atan2(t.dot(right(p, f, rr)), t.dot(f)); };
export function bump(p, f, rad, swim) { let hit = null; for (const s of solids) { if (s.on === false || swim && s.water || p.dot(s.dir) < .97) continue; const need = s.rad + rad, e = dist(p, s.dir); if (e < need) { const t = V().copy(p).addScaledVector(s.dir, -p.dot(s.dir)).normalize(); p.addScaledVector(t, (need - e) / R).normalize(); square(p, f); hit = s; } } return hit; }
export function pose(p, f, h, out = new T.Matrix4()) { right(p, f, rr); zx.copy(f).negate(); out.makeBasis(rr, p, zx); out.setPosition(p.x * (R + h), p.y * (R + h), p.z * (R + h)); return out; }
export function seat(o, p, f, h) { pose(p, f, h, m4); o.position.setFromMatrixPosition(m4); o.quaternion.setFromRotationMatrix(m4); }
