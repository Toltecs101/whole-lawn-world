// All sound is made here in code: no recordings.
// The engine is a four-stroke single cylinder, built one combustion at a time.

export function engineLoop(sr, cycles = 91, fire = 22, seed = 5, punch = 1) { // firing 22 times a second = about 2,600 rpm
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const per = Math.round(sr / fire), n = per * cycles, ex = new Float32Array(n), hiss = new Float32Array(n), white = new Float32Array(n);
  for (let i = 0; i < n; i++) white[i] = rnd() * 2 - 1;
  for (let c = 0; c < cycles; c++) {
    const lope = 1 + .16 * Math.sin(c / cycles * 6.2832 * 6) + (rnd() - .5) * .42, late = (rnd() - .5) * per * .05, misfire = rnd() < .045 ? .35 : 1;
    // the bang down the exhaust, the puff half a cycle later, then valve gear
    for (const [at, amp, rise, fall, air] of [[0, 1.0 * lope * misfire, .0007, .0062, .75], [.5, .2, .0016, .009, .55], [.27, .1, .0002, .0012, 1.6], [.73, .08, .0002, .0011, 1.6]]) {
      const s = Math.round(c * per + at * per + late), len = Math.round(sr * fall * 7);
      for (let i = 0; i < len; i++) { const t = i / sr, e = (1 - Math.exp(-t / rise)) * Math.exp(-t / fall), k = (s + i + n) % n; ex[k] += e * amp; hiss[k] += e * amp * air; }
    }
  }
  const out = new Float32Array(n), band = (src, f, q, g, nl) => { // ring a resonance of the deck, muffler or shroud
    const w = 6.28318 * f / sr, a = Math.sin(w) / (2 * q), a0 = 1 + a, b0 = a / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - a) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { const x = src(i), y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; if (p) out[i] += y * g; }
  };
  const turn = 6.28318 * 2 / per; // the crank turns twice per bang
  const bang = i => ex[i] * (.75 + .25 * white[(i * 5) % n]) + hiss[i] * white[i] * .5;
  for (const [f, q, g] of [[88, 7, .62], [110, 6, 1.35], [132, 8, .85], [176, 8, 1.2], [198, 9, .8], [255, 7, 1.05], [335, 6, .85], [480, 4, .7], [780, 3, .5], [1300, 2, .4]]) band(bang, f, q, g * punch);
  // the roar: air, blades and muffler, thick and nearly steady, pulsing three times a stroke
  const roar = (i, k) => white[(i * k) % n] * (1 + .16 * Math.sin(turn * 1.5 * i + k) + .09 * Math.sin(turn * .5 * i) + .06 * Math.sin(turn * 2 * i + 2 * k));
  for (const [f, q, g, k] of [[92, 2.6, 1.05, 1], [170, 2, .8, 7], [340, 1.3, .52, 3], [700, 1.1, .36, 11], [1400, 1, .28, 13], [3000, .9, .235, 17], [6800, .9, .19, 19]]) band(i => roar(i, k), f, q, g);
  { const k = Math.exp(-6.28318 * 55 / sr); let x1 = 0, y = 0; for (let p = 0; p < 2; p++) { for (let i = 0; i < n; i++) { const x = out[i], z = k * (y + x - x1); x1 = x; y = z; if (p) out[i] = z; } } } // small speakers waste the deepest part
  let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / pk * 1.7) * .9; return out;
}

export function shredLoop(sr, secs = 2.5) { // stalks hitting the blades: a dense crackle, not plain noise
  let s = 99; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, n = sr * secs | 0, o = new Float32Array(n);
  for (let k = 0; k < secs * 520; k++) { const at = rnd() * n | 0, a = .25 + rnd() * rnd(), d = sr * (.0015 + rnd() * .006), hp = .35 + rnd() * .5; let p = 0; for (let i = 0; i < d * 5; i++) { const w = rnd() * 2 - 1, y = w - p * hp; p = w; o[(at + i) % n] += y * a * Math.exp(-i / d); } }
  let pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] / pk * 2) * .8; return o;
}

// built ahead of time, a piece at a time, so pressing Start never stalls
const SR = 44100, made = {}, make = { a: () => engineLoop(SR), b: () => engineLoop(SR, 84, 20.8, 31, 1.15), s: () => shredLoop(SR) }, get = k => made[k] || (made[k] = make[k]());
if (typeof window !== 'undefined') Object.keys(make).forEach((k, i) => setTimeout(() => get(k), 700 + i * 500));
let ac = null, bus, eng, quiet = false, state = { on: false, rate: 0, boot: 0 };
try { quiet = localStorage.getItem('wlw-quiet') === '1'; } catch {}
export const isQuiet = () => quiet;
export function wake() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const g = v => { const x = ac.createGain(); x.gain.value = v; return x; }, filt = (type, f, q = .7, db = 0) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.gain.value = db; return x; };
  const loop = d => { const b = ac.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); const s = ac.createBufferSource(); s.buffer = b; s.loop = true; return s; };
  bus = g(quiet ? 0 : .9); const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; bus.connect(comp).connect(ac.destination);
  const a = loop(get('a')), b = loop(get('b')), ga = g(1), gb = g(0), low = filt('lowshelf', 170, .7, 3), mid = filt('peaking', 240, .9, 2), lp = filt('lowpass', 5000, .5), out = g(0);
  a.connect(ga).connect(low); b.connect(gb).connect(low); low.connect(mid).connect(lp).connect(out).connect(bus); a.start(); b.start(0, 1.3);
  const sh = loop(get('s')), shf = filt('bandpass', 2300, .6), shg = g(0); sh.connect(shf).connect(shg).connect(bus); sh.start();
  const hum = ac.createOscillator(), humg = g(0); hum.type = 'triangle'; hum.frequency.value = 210; hum.connect(filt('lowpass', 900)).connect(humg).connect(bus); hum.start(); // hover models only
  const bz = ac.createOscillator(), bzg = g(0); bz.type = 'sawtooth'; bz.frequency.value = 205; bz.connect(filt('bandpass', 620, 1.4)).connect(bzg).connect(bus); bz.start();
  const wn = loop(Float32Array.from({ length: SR * 3 }, () => Math.random() * 2 - 1)), wf = filt('bandpass', 420, .5), wg = g(0); wn.connect(wf).connect(wg).connect(bus); wn.start();
  eng = { a, b, ga, gb, lp, out, shg, shf, hum, humg, bz, bzg, wg, wf, noise: wn.buffer }; ac.resume().catch(() => {});
}
export function mute() { quiet = !quiet; if (bus) bus.gain.setTargetAtTime(quiet ? 0 : .9, ac.currentTime, .02); try { localStorage.setItem('wlw-quiet', quiet ? '1' : '0'); } catch {} return quiet; }
export const sleep = () => ac && ac.suspend(), rouse = () => ac && ac.resume().catch(() => {});

// x: on, speed 0..1, cut 0..1, load 0..1 (long grass), size 0..1, ride, hover, bee 0..1, gust 0..1
export function engine(x, dt) {
  if (!eng) return; const t = ac.currentTime, to = (p, v, k) => p.setTargetAtTime(v, t, k);
  if (x.on && !state.on) { state.on = true; state.boot = 0; pull(); } if (!x.on && state.on) { state.on = false; to(eng.out.gain, 0, .18); to(eng.a.playbackRate, .35, .25); to(eng.b.playbackRate, .35, .25); }
  if (state.on) {
    state.boot += dt; const up = Math.min(1, Math.max(0, (state.boot - .5) / .5)), surge = Math.sin(t * 7.1) * .012 + Math.sin(t * 2.3) * .014, rate = ((x.ride ? .62 : .72) + (x.ride ? .24 : .27) * Math.min(1, x.speed * 1.5) + .05 * x.speed - .05 * x.cut - .17 * x.load - .05 * x.size + surge * (1 - x.speed * .7)) * (.5 + .5 * up);
    to(eng.a.playbackRate, rate, .09); to(eng.b.playbackRate, rate * .985, .11); to(eng.gb.gain, x.ride ? .85 : 0, .1); to(eng.ga.gain, x.ride ? .8 : 1, .1);
    to(eng.lp.frequency, 3200 + 6500 * x.speed + 2500 * x.cut, .1); to(eng.out.gain, up * (.3 + .13 * x.speed + .09 * x.cut + .12 * x.load), .07);
  }
  to(eng.shg.gain, x.on ? x.cut * (.16 + .16 * x.load) : 0, .035); to(eng.shf.frequency, 2500 - 900 * x.load, .08);
  to(eng.humg.gain, x.on && x.hover ? .035 + .03 * x.speed : 0, .15); to(eng.hum.frequency, 190 + 130 * x.speed, .12);
  to(eng.bzg.gain, x.bee * .035, .1); to(eng.bz.frequency, 198 + Math.sin(t * 9) * 14, .04); to(eng.wg.gain, .012 + .05 * x.gust, .4); to(eng.wf.frequency, 320 + 420 * x.gust, .5);
}
function burst(at, d, f0, f1, v, q = 1, type = 'bandpass') { const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = eng.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.02, d / 4)); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + d + .03); }
function tone(f, at, d, v = .14, type = 'triangle', f1 = 0) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(bus); o.start(t); o.stop(t + d + .02); }
function pull() { burst(0, .3, 900, 2600, .16, 2); for (let i = 0; i < 5; i++) tone(74 + i * 5, .07 + i * .075, .09, .3, 'sawtooth', 52); } // cord, then the first coughs
let step = 0; const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319];
export function sfx(n, k = 1) {
  if (!eng || ac.state !== 'running') return;
  if (n === 'gold') { const f = scale[step++ % 8] * 1.5; tone(f, 0, .16, .09, 'square'); tone(f * 1.5, .05, .28, .09); }
  if (n === 'full') { tone(330, 0, .16, .15, 'square', 300); tone(247, .15, .3, .15, 'square', 220); }
  if (n === 'suck') burst(0, .5, 500, 1700, .16 * k, 1.6);
  if (n === 'charge') { tone(120, 0, .62, .16, 'sawtooth', 620); burst(0, .6, 300, 2400, .12, 3); }
  if (n === 'boom') { tone(150, 0, .5, .75 * k, 'sine', 34); burst(0, .7, 1600, 90, .7 * k, .5, 'lowpass'); tone(420, .03, .9, .13 * k, 'sawtooth', 2600); burst(.1, 1.3, 2600, 500, .15 * k, .8); }
  if (n === 'star') [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, i * .06, .5, .05));
  if (n === 'cash') [784, 988, 1319, 1568].forEach((f, i) => tone(f, i * .06, .3, .11));
  if (n === 'tap') tone(880, 0, .07, .09, 'square', 1320); if (n === 'no') tone(210, 0, .14, .12, 'square', 160);
  if (n === 'buy') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .055, .28, .12, 'square'));
  if (n === 'model') { burst(0, .8, 300, 3400, .2, 1); [392, 523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, .1 + i * .09, .5, .12); tone(f / 2, .1 + i * .09, .4, .1, 'square'); }); }
  if (n === 'clonk') { tone(190, 0, .12, .3 * k, 'square', 90); tone(940, 0, .05, .1 * k); burst(0, .08, 1800, 700, .2 * k, 1); }
  if (n === 'rustle') burst(0, .45, 3600, 1500, .16, .7);
  if (n === 'boing') tone(230, 0, .2, .1, 'sine', 520); if (n === 'step') burst(0, .07, 500, 260, .07, 1);
  if (n === 'fly') { burst(0, 4.4, 180, 700, .34 * k, .6, 'lowpass'); tone(90, 0, 3.8, .12 * k, 'sawtooth', 210); }
  if (n === 'chirp') { const f = 2300 + Math.random() * 1500, m = 2 + Math.random() * 3 | 0; for (let i = 0; i < m; i++) tone(f * (1 + Math.random() * .1), i * .11, .08, .045 * k, 'sine', f * (Math.random() < .5 ? 1.45 : .75)); }
  if (n === 'win') [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * .13, .7, .14));
}
