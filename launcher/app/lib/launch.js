'use strict';
// LaunchCoordinator: the one way into the game, for CAMPAIGN and ONLINE alike. One explicit state machine:
//
//   IDLE -> AUTHENTICATED -> MODE_SELECTED -> HERCULES_CHECKING -> HERCULES_READY -> SPLASH_VISIBLE -> GAME_STARTING -> GAME_READY
//
// Any failure goes back to AUTHENTICATED (or IDLE when nobody is signed in) with an error the launcher page shows, and
// the game is never opened. While a launch is in progress every further launch is refused (no double splash, no second
// window), whatever the page sends. The game is never started before HERCULES_READY.
//
// The steps are injected (main.js wires them to the account, lib/hercules.js, the splash and the game window), so the
// order and the guards can be tested without Electron (launcher/test/hercules.test.mjs).
//   steps.auth(mode)            -> { ok, code?, silent? }            the player is signed in (or offline / skipped for CAMPAIGN)
//   steps.check(mode, progress) -> { ok, code?, details?, attestation? }  HERCULES installed, compatible, intact, initialised
//   steps.splash()              -> Promise resolved after the logo was visible ~5 s and the splash closed
//   steps.open(mode, attestation) -> Promise resolved when the game window is loading (GAME_STARTING)
const EventEmitter = require('events');

const STATES = ['IDLE', 'AUTHENTICATED', 'MODE_SELECTED', 'HERCULES_CHECKING', 'HERCULES_READY', 'SPLASH_VISIBLE', 'GAME_STARTING', 'GAME_READY'];
const MODES = ['campaign', 'online'];
const BUSY = new Set(['MODE_SELECTED', 'HERCULES_CHECKING', 'HERCULES_READY', 'SPLASH_VISIBLE', 'GAME_STARTING']);

class LaunchCoordinator extends EventEmitter {
  constructor({ steps, log = () => {} }) {
    super();
    this.steps = steps; this.log = log;
    this.state = 'IDLE'; this.mode = null; this.error = null; this.progress = null; this.launchId = 0; this.history = [];
  }
  view() { return { state: this.state, mode: this.mode, error: this.error, progress: this.progress, busy: this.busy }; }
  get busy() { return BUSY.has(this.state); }
  to(state, patch = {}) {
    if (!STATES.includes(state)) throw new Error('bad launch state ' + state);
    this.state = state; Object.assign(this, patch);
    this.history.push(state); if (this.history.length > 64) this.history.shift();
    this.log('launch', state, this.mode || '');
    this.emit('change', this.view());
  }
  // the account changed: signed in (or offline / skipped) -> AUTHENTICATED; signed out -> IDLE. Never during a launch.
  authenticated(on) {
    if (this.busy || this.state === 'GAME_READY') return;
    const want = on ? 'AUTHENTICATED' : 'IDLE';
    if (this.state !== want) this.to(want);
  }
  clearError() { if (this.error) { this.error = null; this.emit('change', this.view()); } }

  // CAMPAIGN / ONLINE. Resolves { ok, code } when the launch finished or failed; a refused duplicate resolves at once.
  async launch(mode) {
    if (this.busy) return { ok: false, code: 'BUSY' };
    if (this.state === 'GAME_READY') return { ok: false, code: 'RUNNING' };
    const id = ++this.launchId;
    if (!MODES.includes(mode)) return this.fail('MODE_INVALID', { mode: String(mode) });
    this.to('MODE_SELECTED', { mode, error: null, progress: null });
    try {
      const a = await this.steps.auth(mode);
      if (!a || !a.ok) return this.fail((a && a.code) || 'NOT_AUTHENTICATED', { silent: !!(a && a.silent), signedOut: !!(a && a.signedOut) });
      this.to('HERCULES_CHECKING', { progress: { done: 0, total: 0 } });
      const r = await this.steps.check(mode, (done, total) => { if (this.launchId === id && this.state === 'HERCULES_CHECKING') { this.progress = { done, total }; this.emit('change', this.view()); } });
      if (!r || !r.ok) return this.fail((r && r.code) || 'INIT_FAILED', { details: (r && r.details) || [], detail: r && r.detail });
      this.attestation = r.attestation;
      this.to('HERCULES_READY', { progress: null });
      this.to('SPLASH_VISIBLE');
      await this.steps.splash();
      this.to('GAME_STARTING');
      await this.steps.open(mode, r.attestation);
      return { ok: true };
    } catch (e) {
      this.log('launch failed', e && (e.code || e.message));
      return this.fail((e && e.code) || 'LAUNCH_FAILED', { detail: e && e.message });
    }
  }
  // the game window confirmed the launch token (GAME_STARTING -> GAME_READY)
  gameReady() { if (this.state === 'GAME_STARTING') this.to('GAME_READY'); return this.state === 'GAME_READY'; }
  // the game window closed or failed to load: back to the menu. error: a code, or { code, details } (HERCULES closed an
  // online game because a blocked program kept running: main.js watchPrograms)
  gameClosed(error) {
    const back = this.steps.signedIn && !this.steps.signedIn() ? 'IDLE' : 'AUTHENTICATED';
    this.attestation = null;
    const err = !error ? null : typeof error === 'object' ? { code: String(error.code), mode: this.mode, details: error.details || [], detail: error.detail || null } : { code: error };
    this.to(back, { error: err, progress: null });
  }
  fail(code, extra = {}) {
    const back = extra.signedOut || (this.steps.signedIn && !this.steps.signedIn()) ? 'IDLE' : 'AUTHENTICATED';
    this.attestation = null;
    this.to(back, { error: extra.silent ? null : { code, mode: this.mode, details: extra.details || [], detail: extra.detail || null }, progress: null });
    return { ok: false, code };
  }
}

module.exports = { LaunchCoordinator, STATES, MODES };
