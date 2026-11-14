'use strict';
// One update flow (Roy 07.11: "in the launcher there is no need to ask to update the launcher; it must happen together
// with the update, period, including the anti-cheat").
//
// Every install / update / repair the launcher runs is one job, in this order, behind one progress line:
//   game       the game's files (lib/install.js GameManager.run, exactly as before)
//   hercules   the HERCULES Anti-Cheat package (lib/hercules.js Hercules.install), then the runtime check the old
//              "installation complete" notice used to make the player run by hand (Hercules.bootstrap: the runtime
//              compiles and declares the verified version). It is part of the job now; only a FAILURE is shown.
//   launcher   when the release's signed launcher block names a newer launcher than this one and it can update itself
//              here (lib/selfupdate.js): the package is downloaded and verified against the signed manifest, the job
//              waits for an open game window to close, the hand-over is started and the launcher restarts by itself.
//              (1.7.6) Only a hand-over that really started counts: one that could not start fails the step (SU_SPAWN)
//              and the launcher stays open.
//              Nothing asks the player.
// kind 'launcher' is the launcher step alone (a release that only carries a newer launcher, or a launcher below
// launcher.minimum: then there is no manifest for the game, only the signed launcher block that came with the refusal).
// kind 'hercules' is the HERCULES step (and the launcher step when needed) without the game's files.
//
// The trust chain is untouched: the manifest signature (lib/manifest.js openManifest) and the launcher key are checked
// before anything here runs; every downloaded byte is checked against the signed manifest by the parts themselves.
//
// Events, all with `step` ('game' | 'hercules' | 'launcher'): 'steps' [names], 'step' { step }, 'phase' { phase, total },
// 'progress' { phase, done, total, file, speed }, 'retry' { attempt }. An error carries e.step (where it happened) and
// e.flow (what had finished before it), so the launcher page can say the game is in place even when the launcher's own
// step failed.
const EventEmitter = require('events');
const { splitManifest } = require('./hercules');
const { cmpSemver } = require('./manifest');

class FlowError extends Error {
  constructor(msg, code, extra = {}) { super(msg); this.code = code; Object.assign(this, extra); }
}

class UpdateFlow extends EventEmitter {
  // opts: { mgr: GameManager, herc: Hercules, selfUpdater: SelfUpdater, launcherVersion, log }
  constructor(opts) {
    super();
    this.mgr = opts.mgr; this.herc = opts.herc; this.selfUpdater = opts.selfUpdater;
    this.launcherVersion = opts.launcherVersion;
    this.log = opts.log || (() => {});
  }

  // Does the release carry a launcher this one must become, and can it do so here?
  // { need, ok, code, to, install }: need = latest is newer than this launcher; ok = selfupdate can run here (else code says why)
  async launcherStep(launcherInfo) {
    if (!launcherInfo || typeof launcherInfo.latest !== 'string') return { need: false, ok: false, code: null, to: null, install: null };
    const to = launcherInfo.latest;
    if (!this.launcherVersion || cmpSemver(this.launcherVersion, to) >= 0) return { need: false, ok: false, code: null, to, install: null };
    if (!this.selfUpdater) return { need: true, ok: false, code: 'SU_UNSUPPORTED', to, install: null };
    let c;
    try { c = await this.selfUpdater.check(launcherInfo); } catch (e) { c = { ok: false, code: 'SU_ERROR', install: null }; }
    return { need: true, ok: !!c.ok, code: c.ok ? null : c.code || 'SU_ERROR', to, install: c.install || null };
  }

  // The steps a job of this kind runs (the launcher one only when it is needed and possible)
  static steps(kind, launcher) {
    if (kind === 'launcher') return ['launcher'];
    const s = kind === 'hercules' ? ['hercules'] : ['game', 'hercules'];
    if (launcher && launcher.need && launcher.ok) s.push('launcher');
    return s;
  }

  // Run one job. opts: { kind: 'install' | 'update' | 'repair' | 'hercules' | 'launcher', root, manifest (verified, with
  // .signed), launcherInfo (the signed launcher block; null = no launcher step), signal, mayApply(), waitApply(),
  // beforeHandover(h) (the launcher writes its restart record here, right before the hand-over) }.
  // Resolves { steps, game, hercules: { version, upToDate, downloaded }, launcher: { to, kind, type }, restarting,
  // launcherSkipped: code | null }. When restarting is true the hand-over was started and the caller must quit.
  async run({ kind, root, manifest, launcherInfo, signal, mayApply, waitApply, beforeHandover }) {
    const launcher = await this.launcherStep(launcherInfo);
    if (kind === 'launcher') {
      if (!launcher.need) throw new FlowError('this launcher is already the latest', 'SU_UPTODATE', { step: 'launcher' });
      if (!launcher.ok) throw new FlowError('this launcher cannot update itself here', launcher.code, { step: 'launcher' });
    }
    const steps = UpdateFlow.steps(kind, launcher);
    const result = { steps, game: null, hercules: null, launcher: null, restarting: false, launcherSkipped: launcher.need && !launcher.ok ? launcher.code : null, to: launcher.need ? launcher.to : null };
    if (steps.includes('hercules')) {
      if (!manifest) throw new FlowError('no release manifest', 'NO_MANIFEST', { step: steps[0] });
      if (!root) throw new FlowError('no installation folder', 'NOT_INSTALLED', { step: steps[0] });
    }
    this.emit('steps', steps);
    let step = null;
    const fwd = (name) => (p) => this.emit(name, { ...p, step });
    const onPhase = fwd('phase'), onProgress = fwd('progress'), onRetry = fwd('retry');
    const parts = [this.mgr, this.herc, this.selfUpdater].filter(Boolean);
    for (const em of parts) { em.on('phase', onPhase); em.on('progress', onProgress); em.on('retry', onRetry); }
    const begin = (s) => { step = s; this.emit('step', { step: s }); };
    try {
      if (steps.includes('game')) {
        begin('game');
        result.game = await this.mgr.run({ root, manifest: splitManifest(manifest).game, mode: kind, signal, mayApply, waitApply });
      }
      if (steps.includes('hercules')) {
        begin('hercules');
        const r = await this.herc.install(root, manifest, { signal, gameMarker: await this.mgr.readMarker(root) });
        // the runtime check the completion notice used to run on "Continue to HERCULES verification" (no token is kept)
        try { await this.herc.bootstrap(root, r.info, { mode: 'campaign' }); }
        catch (e) { throw Object.assign(e, { bootstrap: true, hercules: { version: r.version, upToDate: r.upToDate } }); }
        result.hercules = { version: r.version, upToDate: r.upToDate, downloaded: r.downloaded };
        this.log('hercules', r.upToDate ? 'up to date' : 'installed', r.version);
      }
      if (steps.includes('launcher')) {
        begin('launcher');
        const h = await this.selfUpdater.prepare(launcherInfo, { signal });
        // the launcher cannot be replaced while the game window it opened is running: wait for it, as the game step does
        if (mayApply && !mayApply()) { this.emit('phase', { phase: 'waiting-for-game', step }); await waitApply(); }
        if (signal && signal.aborted) throw new FlowError('cancelled', 'ABORTED');
        this.emit('phase', { phase: 'restarting', total: 0, step });
        if (beforeHandover) await beforeHandover(h);
        // (1.7.6) resolves only once the setup / script has really started; SU_SPAWN otherwise, and the launcher stays
        const started = await this.selfUpdater.handover(h);
        result.launcher = { to: launcher.to, kind: h.install.kind, type: h.type, ...(started && started.pid ? { pid: started.pid } : {}) };
        result.restarting = true;
        this.log('self-update: handed over to', h.type, h.spawn && h.spawn.file);
      }
      return result;
    } catch (e) {
      if (e && typeof e === 'object') { e.step = e.step || step; e.flow = result; }
      throw e;
    } finally {
      for (const em of parts) { em.off('phase', onPhase); em.off('progress', onProgress); em.off('retry', onRetry); }
    }
  }
}

module.exports = { UpdateFlow, FlowError };
