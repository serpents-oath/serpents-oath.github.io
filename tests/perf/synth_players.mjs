// Perf audit (07.11): synthetic online players for the local Realtime stand-in (tests/perf/rt_stub.mjs). Each one is a
// plain websocket client speaking the same Phoenix protocol the game's vendored library does, joins `world` (presence,
// signed) and its zone channel, and sends the SAME signed `st` position messages a real page sends (js/online/realtime.js
// tick: c, q, t, x, y, z, r, a, h, m, k, zn, now and then an act `e`), at RT.hz while moving and a beat every 3 s while
// still. A `runner` also sends monster states ('ms' batches as js/online/authority.js entry() makes them, N monsters at the
// hot/warm/idle rates) so a page can be measured as the receiver of a crowd's monsters too. Everything is really signed
// (WebCrypto ECDSA P-256, as live), so the page verifies every message as it would a real player's. No rendering, no game
// logic: a synthetic player costs the page exactly the network work a real one does, and nothing else.
//   const S = await spawnSynth(stub, { n: 10, zone: 'w.5.5', around: { x, z }, radius: 30, moving: true, hz: 5, acts: .1 });
//   S.players[i].moveTo(x, z) / .setMoving(b) / .act(kind, ...)   S.runner(k) starts monster states for k monsters   S.close()
import crypto from 'node:crypto';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const b64u = (u8) => Buffer.from(u8).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const round = (v, k = 100) => Math.round(v * k) / k;
const uuid = (i) => `aaaaaaaa-0000-4000-8000-${String(100000000000 + i).slice(-12)}`;

export class SynthPlayer {
  constructor(stub, { i, id = uuid(i), name = 'Synth' + i, level = 40, zone, x, z, hz = 5, beat = 3000, moving = true, radius = 25, acts = 0, speed = 4 }) {
    Object.assign(this, { stub, i, id, name, level, zone, x, z, cx: x, cz: z, hz, beat, moving, radius, acts, speed, q: 0, sent: 0, bytes: 0, ry: 0, ang: Math.random() * 6.28, actN: 0, open: false, joined: new Set() });
    this.y = null;
  }
  async connect() {
    this.keys = await subtle.generateKey(ECDSA, true, ['sign', 'verify']);
    this.pub = b64u(new Uint8Array(await subtle.exportKey('raw', this.keys.publicKey)));
    this.stub.character(this.id, { name: this.name, level: this.level, appearance: {} });
    await fetch(`http://127.0.0.1:${this.stub.port}/rest/v1/rpc/rt_hello`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p_character: this.id, p_key: this.pub }) });
    this.ws = new WebSocket(`ws://127.0.0.1:${this.stub.port}/realtime/v1/websocket?apikey=synth&vsn=1.0.0`);
    this.ref = 0; this.pending = new Map();
    this.ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } const [, ref, topic, event] = m; if (event === 'phx_reply' && this.pending.has(ref)) { this.pending.get(ref)(m[4]); this.pending.delete(ref); } void topic; };
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.open = true;
    await this.join('realtime:world', { presence: { key: this.id, enabled: true } }); // (supabase-js prefixes every topic with realtime:)
    await this.join('realtime:zone:' + this.zone);
    await this.track();
    this.hbT = setInterval(() => this.push('phoenix', 'heartbeat', {}), 25000);
    this.lastSent = 0; this.lastPos = { x: this.x, z: this.z };
    this.loopT = setInterval(() => this.tick(), 50);
    return this;
  }
  push(topic, event, payload, joinRef = this.joined.has(topic) ? topic : null) {
    const ref = String(++this.ref);
    const str = JSON.stringify([joinRef ? '1' : null, ref, topic, event, payload]);
    this.bytes += str.length; this.sent++;
    this.ws.send(str);
    return new Promise((res) => { this.pending.set(ref, res); setTimeout(() => { this.pending.delete(ref); res(null); }, 10000); });
  }
  async join(topic, extra = {}) { await this.push(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '', enabled: false }, private: true, ...extra }, access_token: 'tok' }, null); this.joined.add(topic); }
  async sign(obj) { const d = JSON.stringify(obj); const s = new Uint8Array(await subtle.sign(SIGN, this.keys.privateKey, enc.encode(d))); return { d, s: b64u(s) }; }
  async track() { const msg = await this.sign({ c: this.id, t: Date.now(), z: this.zone, sl: { level: this.level, weapon: 'village_spear' } }); return this.push('realtime:world', 'presence', { type: 'presence', event: 'track', payload: { c: this.id, ...msg } }); }
  // a position message, as realtime.js tick() builds it
  async sendState(e = null) {
    const anim = this.moving ? 'run' : 'idle';
    const msg = await this.sign({ c: this.id, q: ++this.q, t: Date.now(), x: round(this.x), y: this.y, z: round(this.z), r: round(this.ry, 1000), a: anim, h: 400, m: 400, k: 0, ...(e ? { e } : {}), zn: this.zone });
    this.push('realtime:zone:' + this.zone, 'broadcast', { type: 'broadcast', event: 'st', payload: { c: this.id, ...msg } });
  }
  tick() {
    if (!this.open) return;
    const now = performance.now(), dt = .05;
    if (this.moving) { // a lazy circle round the spot it was given
      this.ang += dt * this.speed / Math.max(4, this.radius);
      this.x = this.cx + Math.cos(this.ang) * this.radius; this.z = this.cz + Math.sin(this.ang) * this.radius; this.ry = this.ang + Math.PI / 2;
    }
    let e = null;
    if (this.acts > 0 && Math.random() < this.acts * dt) { e = [++this.actN, 'a', 0, .5, 0]; }
    const due = e ? true : now - this.lastSent >= (this.moving ? 1000 / this.hz : this.beat);
    if (!due) return;
    this.lastSent = now;
    this.sendState(e).catch(() => {});
  }
  moveTo(x, z) { this.cx = x; this.cz = z; }
  setMoving(b) { this.moving = !!b; }
  // monster states, as authority.js flush() sends them: `k` monsters near, `hot` of them busy (6/s), the rest idle (1/s)
  startRunner(k = 20, { hot = 6, x = this.cx, z = this.cz } = {}) {
    const mons = []; for (let i = 0; i < k; i++) mons.push({ i: `sp:${this.i}:${i}`, x: x + (Math.random() - .5) * 60, z: z + (Math.random() - .5) * 60, f: Math.random() * 6, h: 300, mh: 300, s: i < hot ? 'chase' : 'idle', ty: 'boar', next: 0, ang: Math.random() * 6 });
    const gap = 140; let lastSend = 0;
    this.runT = setInterval(async () => {
      const now = performance.now(); if (now - lastSend < gap) return;
      const due = mons.filter((m) => now >= m.next); if (!due.length) return; lastSend = now;
      const m = [];
      for (const o of due.slice(0, 64)) {
        const busy = o.s === 'chase'; o.next = now + (busy ? 1000 / 6 : 1000);
        if (busy) { o.ang += .1; o.x += Math.cos(o.ang) * .4; o.z += Math.sin(o.ang) * .4; }
        m.push({ i: o.i, x: round(o.x, 20), z: round(o.z, 20), f: round(o.f), h: o.h, mh: o.mh, s: o.s, a: busy ? { moving: 1, attackT: round(Math.random()) } : {}, ty: o.ty, ...(Math.random() < .2 ? { sp: [o.ty, 20, 4, 0] } : {}) });
      }
      const msg = await this.sign({ c: this.id, t: Date.now(), p: { t: Date.now(), m } });
      this.push('realtime:zone:' + this.zone, 'broadcast', { type: 'broadcast', event: 'ms', payload: { c: this.id, ...msg } });
    }, 50);
  }
  close() { this.open = false; clearInterval(this.loopT); clearInterval(this.hbT); clearInterval(this.runT); try { this.ws.close(); } catch { /* */ } }
}

export async function spawnSynth(stub, { n = 1, zone, around, radius = 25, moving = true, hz = 5, acts = 0, from = 0, level = 40 } = {}) {
  const players = [];
  for (let i = 0; i < n; i++) {
    const a = (i / Math.max(1, n)) * Math.PI * 2, r = 3 + Math.random() * radius;
    const p = new SynthPlayer(stub, { i: from + i, zone, x: around.x + Math.cos(a) * r, z: around.z + Math.sin(a) * r, hz, moving, radius: 4 + Math.random() * 6, acts, level });
    players.push(p);
  }
  // (a few at a time: a real crowd never connects in the same millisecond either)
  for (let i = 0; i < players.length; i += 4) await Promise.all(players.slice(i, i + 4).map((p) => p.connect()));
  return {
    players,
    sent: () => players.reduce((a, p) => a + p.sent, 0), bytes: () => players.reduce((a, p) => a + p.bytes, 0),
    runner: (k, o) => players[0]?.startRunner(k, o),
    setMoving: (b) => players.forEach((p) => p.setMoving(b)),
    close: () => players.forEach((p) => p.close()),
  };
}
