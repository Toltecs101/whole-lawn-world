// Connects players on an ordinary website. Two paths run side by side:
//  - a direct browser-to-browser link, used whenever both networks allow it
//  - a public message relay over a normal secure web connection, for when they don't
// Everything sent through the relay is encrypted with a key made from the planet code.
import { joinRoom } from 'trystero';
const RELAYS = globalThis.__mqtt || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const te = new TextEncoder(), td = new TextDecoder(), AWAY = 12000, HELLO = 4000;
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

class Relay { // the few parts of MQTT 3.1.1 this needs
  constructor(url, topic, onData, onUp) { Object.assign(this, { url, topic, onData, onUp, up: false, dead: false, wait: 1000 }); this.open(); }
  pack(type, body) { const l = []; let n = body.length; do { let x = n % 128; n = n >> 7; if (n) x |= 128; l.push(x); } while (n); const o = new Uint8Array(1 + l.length + body.length); o[0] = type; o.set(l, 1); o.set(body, 1 + l.length); return o; }
  str(s) { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  open() {
    if (this.dead) return; let w; try { w = this.w = new WebSocket(this.url, 'mqtt'); } catch { return this.again(); } w.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
    const slow = setTimeout(() => { if (!this.up) try { w.close(); } catch {} }, 12000);
    w.onopen = () => w.send(this.pack(0x10, [...this.str('MQTT'), 4, 2, 0, 40, ...this.str('wlw' + rid(9))]));
    w.onmessage = e => { const d = new Uint8Array(e.data), j = new Uint8Array(buf.length + d.length); j.set(buf); j.set(d, buf.length); buf = j;
      for (;;) { if (buf.length < 2) return; let i = 1, n = 0, m = 1; for (;;) { if (i >= buf.length) return; const b = buf[i++]; n += (b & 127) * m; m *= 128; if (!(b & 128)) break; if (i > 5) return w.close(); } if (buf.length < i + n) return; const k = buf[0] >> 4, b = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (k === 2) { if (b[1]) return w.close(); w.send(this.pack(0x82, [0, 1, ...this.str(this.topic), 0])); } else if (k === 9) { this.up = true; this.wait = 1000; clearInterval(this.ping); this.ping = setInterval(() => { try { w.send(new Uint8Array([0xc0, 0])); } catch {} }, 18000); this.onUp(this); } else if (k === 3) this.onData(b.slice(2 + (b[0] << 8 | b[1])), this); } };
    w.onclose = () => { clearTimeout(slow); if (this.w === w) { this.up = false; clearInterval(this.ping); this.again(); } };
  }
  again() { if (this.dead) return; clearTimeout(this.t); this.t = setTimeout(() => this.open(), this.wait); this.wait = Math.min(15000, this.wait * 1.7); }
  kick() { if (this.dead || this.up) return; this.wait = 1000; clearTimeout(this.t); const w = this.w; this.w = null; try { w && w.close(); } catch {} this.open(); }
  send(bytes) { const w = this.w; if (!this.up || !w || w.readyState !== 1 || w.bufferedAmount > 60000) return; const t = this.str(this.topic), b = new Uint8Array(t.length + bytes.length); b.set(t); b.set(bytes, t.length); w.send(this.pack(0x30, b)); }
  close() { this.dead = true; clearTimeout(this.t); clearInterval(this.ping); try { this.w && this.w.close(); } catch {} }
}

async function secrets(name) {
  const base = await crypto.subtle.importKey('raw', te.encode(name), 'PBKDF2', false, ['deriveBits']), bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('whole-lawn-world/1'), iterations: 150000 }, base, 512));
  return { topic: 'wlw/' + Array.from(bits.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}

export const lobby = {
  async join(name) {
    const me = rid(8), here = new Map(), hs = new Set(), { topic, key } = await secrets(name); let seq = Date.now(), gone = false, hello = 0, sent = null, room = null, act = null;
    const fire = (left = []) => hs.forEach(h => h({ peers: [...here.values()].map(p => p.pub), left: left.map(p => p.pub) }));
    const drop = i => { const p = here.get(i); if (p) { here.delete(i); fire([p]); } };
    const hear = (m, path) => { // the same message can arrive by several paths: keep the newest
      if (gone || !m || typeof m !== 'object' || typeof m.i !== 'string' || m.i.length > 40 || m.i === me || !Number.isFinite(m.s)) return; const now = Date.now(); let p = here.get(m.i); if (m.bye) { if (p && m.s > p.s) drop(m.i); return; }
      if (!m.d || typeof m.d !== 'object') return; const fresh = !p; if (!p) { if (here.size >= 12) return; p = { s: 0, at: 0, via: new Map(), pub: null }; here.set(m.i, p); } p.via.set(path, now); p.at = now; if (m.s <= p.s) return; p.s = m.s; p.pub = { peer: m.i, sameTab: false, kind: 'viewer', presence: m.d, direct: now - (p.via.get('direct') || 0) < 3000 }; if (fresh) hello = 0; fire(); };
    const lock = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(o)))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); return b; };
    const relays = RELAYS.map(u => new Relay(u, topic, async (b, r) => { if (b.length < 30 || b.length > 9000) return; try { hear(JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))), r); } catch {} }, () => { hello = 0; fire(); }));
    const route = async (o, all) => { // use one relay that everyone still needing it can hear, or all of them until that is known
      const now = Date.now(), need = [...here.values()].filter(p => now - (p.via.get('direct') || 0) > 3000); if (!all && !need.length) return; const live = relays.filter(r => r.up), good = all ? null : live.find(r => need.every(p => now - (p.via.get(r) || 0) < 10000)), to = good ? [good] : live; if (!to.length) return; const b = await lock(o); for (const r of to) r.send(b); };
    const direct = () => { try { room = joinRoom({ appId: 'whole-lawn-world', password: name, identity: 'none', relayConfig: globalThis.__relays ? { urls: globalThis.__relays } : { redundancy: 7 } }, name); act = room.makeAction('p2'); act.onMessage(m => hear(m, 'direct')); room.onError(() => {}); } catch { room = act = null; } };
    if (!globalThis.__noDirect) direct();
    const tick = setInterval(() => { const now = Date.now(), l = []; for (const [i, p] of here) if (now - p.at > AWAY) { here.delete(i); l.push(p); } if (l.length) fire(l); }, 1000);
    const bye = () => { const o = { i: me, s: ++seq, bye: 1 }; if (act) act.send(o).catch(() => {}); return route(o, true).catch(() => {}); };
    const back = () => { if (!document.hidden) { hello = 0; relays.forEach(r => r.kick()); } }; document.addEventListener('visibilitychange', back); addEventListener('online', back); addEventListener('pagehide', bye);
    return { name, me, status: () => relays.some(r => r.up) || [...here.values()].some(p => p.pub && p.pub.direct) ? 'online' : 'connecting',
      onPeers(h) { hs.add(h); return () => hs.delete(h); },
      async presence(d) { if (gone) return; sent = d; const now = Date.now(), all = now - hello > HELLO, o = { i: me, s: ++seq, d }; if (all) hello = now; if (act && Object.keys(room.getPeers()).length) act.send(o).catch(() => {}); await route(o, all); },
      async leave() { await bye(); gone = true; clearInterval(tick); document.removeEventListener('visibilitychange', back); removeEventListener('online', back); removeEventListener('pagehide', bye); setTimeout(() => relays.forEach(r => r.close()), 300); if (room) await room.leave().catch(() => {}); } };
  }
};
