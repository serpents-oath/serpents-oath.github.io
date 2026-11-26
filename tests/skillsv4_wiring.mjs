// SKILLS V4 batch 0 (Roy 15.11): the wiring in a real browser (headless Chromium, the online dev start, the page's stand-in
// server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   off      the switch off for the page (?skillsv4=0; ON by default since Roy 16.11): js/skillsv4/online.js never loads, no SKL id in SKILLS, no g.sv4, the bar as before
//   on       ?skillsv4=1: the 11 reference skills (and every batch's authored ones) registered (name, icon from the sheet, mana / cd by the rules), all 193 icons,
//            Salmon Toss on the bar in Charge's place, the old kit converted (successors on the same slot), the save keeps the
//            old kit exactly and adds jobKitV4, the 'soon' lock for skills not authored yet
//   cast     every reference skill casts at the dev start: damage of each attack (beu x tierK x JOB_MUL x .8 x her unit, within
//            the blow's spread), its effect (mark, root + pull, buff, shield + debt, dash, heal over time + mana), its mana and cd
//   prims    shield / partyHeal through the allies layer, the debt's messages (clamped, never under 1 HP), the placed trap
//   shop     the warrior trainer sells the authored v4 skills of its job only (priceV4), learn_v4_skill through the stand-in,
//            the drachma taken, the skill in her kit; skills_v4_sync refunds an orphan once (and only once)
//   window   the skills window shows the v4 tree (category tabs, a row per tier, 'soon' nodes)
//   node tests/skillsv4_wiring.mjs [off|on|cast|prims|shop|window ...]   Env: PORT (default 9833), PW_CORE, CHROMIUM
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9833);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const REFS = ['SKL-000', 'SKL-001', 'SKL-003', 'SKL-006', 'SKL-009', 'SKL-010', 'SKL-012', 'SKL-015', 'SKL-016', 'SKL-126', 'SKL-192'];
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const foe = (type = 'skeleton', dist = 4, side = 0) => { const p = g.player, a = p.facing + side;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); return od(amt, from, op); }; e.__log = log;
    return e; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); };
  return { clear, foe, wear };
})();`;

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  // ------------------------------------------------------------------------------------------------ off
  if (want('off')) {
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 12, w: 800, h: 450, label: 'off', q: '&skillsv4=0' });
    const r = await page.evaluate(async () => {
      const g = __g, { SKILLS, EXTRA_ICONS } = await import('/js/weapons.js');
      const mods = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /skillsv4\//.test(n));
      return { sv4: !!g.sv4, skl: Object.keys(SKILLS).filter((k) => k.startsWith('SKL-')).length, icons: Object.keys(EXTRA_ICONS).filter((k) => k.startsWith('SKL-')).length,
        mods: mods.map((n) => n.replace(/^.*\/js\//, '')), slots: [...g.hero.slots], skills: [...g.hero.skills], kitV4: 'jobKitV4' in g.hero.toJSON(), sv4Debt: !!g.sv4Debt };
    });
    ok('off: no g.sv4, no SKL record, no SKL icon, no debt layer', !r.sv4 && !r.skl && !r.icons && !r.sv4Debt, r);
    ok('off: only the switch module of js/skillsv4 loads (flags.js)', r.mods.length === 1 && /flags\.js$/.test(r.mods[0]), r.mods);
    ok('off: the save has no jobKitV4; Charge on the bar as before', !r.kitV4 && r.skills.includes('charge'), { slots: r.slots, skills: r.skills });
    ok('off: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------------ on: a warrior, the dev start
  const need = ['on', 'cast', 'prims', 'shop', 'window'].some(want);
  if (need) {
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 200, w: 800, h: 450, label: 'on', q: '&skillsv4=1&skillswa=0&god=1' });
    await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
    await quiet(page); await page.addScriptTag({ content: BENCH });
    const r0 = await page.evaluate(async () => {
      const g = __g, { SKILLS, EXTRA_ICONS, iconFor } = await import('/js/weapons.js');
      const skl = Object.keys(SKILLS).filter((k) => k.startsWith('SKL-')).sort();
      const icon = await iconFor('SKL-001'), icon2 = await iconFor('SKL-150');
      return { skl, icons: Object.keys(EXTRA_ICONS).filter((k) => k.startsWith('SKL-')).length, icon: /^(blob:|data:image\/)/.test(String(icon)), icon2: /^(blob:|data:image\/)/.test(String(icon2)),
        slots: [...g.hero.slots], skills: [...g.hero.skills], name: SKILLS['SKL-001']?.name, debt: !!g.sv4Debt };
    });
    if (want('on')) {
      const au0 = await page.evaluate(async () => Object.keys((await import('/js/skillsv4/skills/index.js')).AUTHORED).sort());
      ok('on: the 11 reference skills and every batch\'s authored ones registered in SKILLS', REFS.every((id) => r0.skl.includes(id)) && JSON.stringify(r0.skl) === JSON.stringify(au0), r0.skl);
      ok('on: an icon for each of the 193 (EXTRA_ICONS), iconFor gives the sheet cell', r0.icons === 193 && r0.icon && r0.icon2, { icons: r0.icons, icon: r0.icon });
      ok('on: Salmon Toss in her skills and on her bar, Charge gone from both', r0.skills.includes('SKL-000') && r0.slots.includes('SKL-000') && !r0.skills.includes('charge') && !r0.slots.includes('charge'), { slots: r0.slots, skills: r0.skills });
      ok('on: the debt layer is up', r0.debt);
      const { AUTHORED_IDS } = await import('../tools/skillsv4_sql.mjs'), au = await page.evaluate(async () => Object.keys((await import('/js/skillsv4/skills/index.js')).AUTHORED).sort());
      ok('on: the SQL generator\'s authored list (sold on the server) = skills/index.js AUTHORED', JSON.stringify(au) === JSON.stringify([...AUTHORED_IDS].sort()), au);
    }
    // a warrior of job 2 at 200 (the stand-in: the job record given), her v4 kit follows the job
    await freshServer(page, { level: 200, jobs: { warrior: { level: 200, exp: 0, tier: 4, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
    await page.evaluate(async () => { await window.__B.wear('sa_grove_kopis@39', 'sa_shepherd_bulwark@39'); });
    await gwait(page, 1.5);
    const r1 = await page.evaluate(() => { const g = __g, V = g.sv4.V; return { active: g.jobs.active, tier: g.jobs.tier, applied: V.applied, kit: V.kits[V.applied], old: V.old[V.applied], slots: [...g.hero.slots] }; });
    if (want('on')) ok('on: her job taken from the server: the v4 kit follows (applied = warrior)', r1.active === 'warrior' && r1.applied === 'warrior', r1);

    // the save: her old kit exactly, the v4 kit beside it
    if (want('on')) {
      const sv = await page.evaluate(() => { const g = __g, V = g.sv4.V, o = g.hero.toJSON(), old = V.old[V.applied]; return { oSkills: o.skills, oSlots: o.slots, kitOld: o.jobKit?.warrior, old, v4: o.jobKitV4, hero: [...g.hero.skills] }; });
      const same = JSON.stringify(sv.oSkills) === JSON.stringify(sv.old.skills) && JSON.stringify(sv.oSlots) === JSON.stringify(sv.old.slots);
      ok('on: the save writes her old kit as loaded (no SKL id in skills / slots / jobKit)', same && !JSON.stringify([sv.oSkills, sv.oSlots, sv.kitOld]).includes('SKL-'), sv);
      ok('on: the save adds jobKitV4 (Salmon Toss in it) and the hero keeps the v4 kit after a save', !!sv.v4?.warrior?.skills?.includes('SKL-000') && sv.hero.includes('SKL-000'), sv.v4);
      const lk = await page.evaluate(async () => { const J = __g.jobs, { AUTHORED } = await import('/js/skillsv4/skills/index.js'), { SKILLS_V4 } = await import('/js/skillsv4/index.js'), soon = SKILLS_V4.find((r) => !AUTHORED[r.id])?.id; return { soonId: soon, soon: J.skillLock(soon), soonText: J.lockText(soon), job: J.skillLock('SKL-126'), jobText: J.lockText('SKL-126'), salmon: J.skillLock('SKL-000'), mine: J.skillLock('SKL-001'), tier: J.skillLock('SKL-192') }; });
      ok('on: the locks: not authored -> soon (when any is left; all 193 are authored now), another job -> job, Salmon free, her own free', (lk.soonId ? lk.soon === 'soon' && lk.soonText : true) && lk.job === 'job' && lk.jobText && lk.salmon === null && lk.mine === null && lk.tier === null, lk);
    }
    if (want('cast') || want('prims') || want('shop') || want('window')) {
      if (want('shop')) {
        // the trainer (Enyo, the warrior's hall): the authored v4 skills of its job she does not own, and no old skill; the priest no job skill
        const st = await page.evaluate(async () => {
          const g = __g; g.hero.addItem('drachma', 1e6); const P = g.jobPlaces.people, shop = P.list.find((p) => p.key === 'enyo').shop, other = P.list.find((p) => p.key === 'sibyl').shop, { BY_ID } = await import('/js/skillsv4/index.js'), { priceV4 } = await import('/js/skillsv4/kit.js');
          const sk = g.shops.stock(shop).filter((o) => o.kind === 'skill'), os = g.shops.stock(other).filter((o) => o.kind === 'skill');
          const { SOURCE } = await import('/js/online/skillecon.js'), cities = [...new Set(Object.values(SOURCE).filter((x) => x.src === 'priest').map((x) => x.city).filter(Boolean))];
          const pr = cities.flatMap((c) => g.shops.stock({ role: 'priest', place: c, S: { cx: 0, cz: 0 } }).filter((o) => o.kind === 'skill').map((o) => o.id)), priest = cities.length;
          const { JOB_SKILLS } = await import('/js/online/jobskills.js');
          const { AUTHORED } = await import('/js/skillsv4/skills/index.js'), wantIds = Object.keys(AUTHORED).filter((id) => BY_ID.get(id)?.job === 'warrior' && !g.hero.skills.includes(id)).sort();
        return { want: wantIds, ids: sk.map((o) => o.id).sort(), prices: sk.every((o) => o.price[0].n === priceV4(o.id)), jobs: [...new Set(sk.map((o) => BY_ID.get(o.id)?.job))], other: os.map((o) => ({ id: o.id, can: o.can, prof: o.profOther || null, ask: !!o.confirm?.text?.en, note: o.note?.en || '' })), priestJob: pr.filter((id) => JOB_SKILLS[id]), priest: !!priest };
        });
        ok('shop: Enyo sells exactly the authored warrior v4 skills she does not own (of the references: 003 006 015 192), at priceV4, no old skill', JSON.stringify(st.ids) === JSON.stringify(st.want) && ['SKL-003', 'SKL-006', 'SKL-015', 'SKL-192'].every((id) => st.ids.includes(id)) && st.prices && st.jobs.length === 1 && st.jobs[0] === 'warrior', st);
        const m126 = st.other.find((o) => o.id === 'SKL-126');
        ok('shop (Roy r37): the wizard\'s trainer sells a warrior Mana Bloom too: marked another profession\'s, asked first', !!m126 && m126.can && m126.prof === 'otherProf' && m126.ask && /not of your profession/.test(m126.note), st.other);
        ok('shop: a priest sells no old job skill', st.priest && !st.priestJob.length, st);
        const lv = await page.evaluate(() => { const g = __g, H = g.hero, L0 = H.level, shop = g.jobPlaces.people.list.find((p) => p.key === 'enyo').shop; H.level = 30; const o = g.shops.stock(shop).filter((x) => x.kind === 'skill'); H.level = L0; const f = (id) => o.find((x) => x.id === id); return { b: f('SKL-003') && { can: f('SKL-003').can }, d: f('SKL-015') && { can: f('SKL-015').can, note: f('SKL-015').note?.en } }; });
        ok('shop (Roy 15.11): above her level a skill is shown but not sold (Guardian\'s Debt, 49, at 30); War Breath (27) is', lv.b?.can === true && lv.d?.can === false && /level 49/.test(lv.d.note || ''), lv);
        const b = await page.evaluate(async () => { const g = __g, H = g.hero, shop = g.jobPlaces.people.list.find((p) => p.key === 'enyo').shop; const d0 = H.count('drachma'); const r = await g.shops.buy(shop, 's:SKL-003', 1); return { r: !!r, paid: d0 - H.count('drachma'), has: H.skills.includes('SKL-003'), kit: g.sv4.V.kits.warrior.skills.includes('SKL-003') }; });
        ok('shop: buying War Breath at the trainer: 5800 drachmas, in her skills and her v4 kit', b.r && b.paid === 5800 && b.has && b.kit, b);
        // skills_v4_sync (the stand-in): her orphans refunded once, never twice
        const rf = await page.evaluate(async () => {
          const g = __g, H = g.hero, row = window.__dv.row, { refundable } = await import('/js/skillsv4/kit.js');
          row.learnt = ['skill_002', 'pierce']; delete row.sv4; // (two bought old skills; the orphans among them, and those in her kits, refunded)
          const kits = Object.values(g.jobs.kit || {}).flatMap((k) => k?.skills || []);
          let want = 0; for (const v of refundable(row.learnt.map((id) => ({ skill_id: id, fee: 0, source: 'learn' })), kits).values()) want += v;
          const d0 = H.count('drachma'); g.sv4.V.synced = false; await g.sv4.sync(); const d1 = H.count('drachma'); g.sv4.V.synced = false; await g.sv4.sync(); const d2 = H.count('drachma');
          return { want, first: d1 - d0, second: d2 - d1, refund: g.sv4.V.refund };
        });
        ok('shop: skills_v4_sync refunds her orphans once (the stand-in, kit.js refundable), the second call nothing', rf.want > 0 && rf.first === rf.want && rf.second === 0, rf);
      }
      // learn the warrior's references (the stand-in sells them), then cast each
      const learn = await page.evaluate(async () => {
        const g = __g, H = g.hero; H.addItem('drachma', 5e6); const out = {};
        for (const id of ['SKL-001', 'SKL-003', 'SKL-006', 'SKL-009', 'SKL-010', 'SKL-012', 'SKL-015', 'SKL-016', 'SKL-192']) { const d0 = H.count('drachma'); const r = await g.sv4.learn(id); out[id] = { ok: r.ok, code: r.code, paid: d0 - H.count('drachma'), price: (await import('/js/skillsv4/kit.js')).priceV4(id) }; }
        return out;
      });
      // (the dev start owns every old skill: those with a successor are hers already, converted at no cost)
      const conv = await page.evaluate(async () => { const { successor } = await import('/js/skillsv4/kit.js'); return __g.sv4.V.old.warrior.skills.map(successor).filter(Boolean); });
      if (want('shop')) {
        ok('shop: learn_v4_skill buys each warrior reference she does not own at its price (stand-in)', Object.entries(learn).every(([id, x]) => (x.ok && x.paid === x.price) || (x.code === 'SKILL_KNOWN' && x.paid === 0 && (conv.includes(id) || id === 'SKL-003'))), learn);
        ok('shop: a converted one is never sold again (SKILL_KNOWN, nothing paid)', ['SKL-001', 'SKL-012', 'SKL-016'].every((id) => learn[id].code === 'SKILL_KNOWN' && learn[id].paid === 0), learn);
      }
    }
    if (want('cast')) {
      await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
      await gwait(page, .5);
      const res = {};
      for (const id of ['SKL-000', 'SKL-001', 'SKL-012', 'SKL-010', 'SKL-006', 'SKL-016', 'SKL-192', 'SKL-003', 'SKL-009', 'SKL-015']) {
        const r = await page.evaluate(async (id) => {
          const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
          B.clear(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
          const s = SKILLS[id], c = s.cat, dist = { 'SKL-000': 5, 'SKL-006': 5, 'SKL-192': 6, 'SKL-012': 2.4, 'SKL-016': 3 }[id] ?? 2.2;
          const e = B.foe('skeleton', dist);
          const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
          const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0);
          const want = beu * c.k * unit * dmgMulOf(s);
          const pos0 = { x: p.pos.x, z: p.pos.z }, e0 = { x: e.pos.x, z: e.pos.z }, mp0 = H.mp, pw0 = H.stats.power;
          const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
          window.__pr = { e, want, pos0, e0, mp0, pw0 };
          return { cast, cd, lock: g.jobs.skillLock(id), want: Math.round(want), mana: s.mana, cdRule: s.cd, mpSpent: Math.round(mp0 - H.mp) };
        }, id);
        await gwait(page, id === 'SKL-016' ? 2.6 : id === 'SKL-192' ? 2 : id === 'SKL-012' ? 1.6 : 1.2);
        const a = await page.evaluate((id) => {
          const g = __g, H = g.hero, p = g.player, P = window.__pr, e = P.e, t = g.time;
          const got = e.__log.reduce((x, y) => x + y, 0);
          return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
            pulled: +(Math.hypot(P.e0.x - p.pos.x, P.e0.z - p.pos.z) - Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z)).toFixed(2), mark: (e._t1?.mark || e.markUntil || 0) > t || !!e.marked,
            power: +(H.stats.power - P.pw0).toFixed(3), shield: Math.round(g.mageAllies?.shieldLeft?.() || 0), maxHp: H.maxHp };
        }, id);
        res[id] = { ...r, ...a };
        const dmg = !r.want || (a.ratio >= .75 && a.ratio <= 1.35);
        ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}), ` : ''}${r.mpSpent} mana, cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent > 0, { ...r, ...a });
      }
      ok('cast SKL-000 Salmon Toss: cd 4 s (Roy: Charge\'s place, its 4 s kept)', res['SKL-000'].cd === 4, res['SKL-000']);
      ok('cast SKL-009 Phalanx Rush: moves her, cd 4 (pure mobility)', res['SKL-009'].moved > 4 && res['SKL-009'].cd === 4, res['SKL-009']);
      ok('cast SKL-006 Groundhook: pulls the foe toward her', res['SKL-006'].pulled > .8, res['SKL-006']);
      ok('cast SKL-003 War Breath: her power up', res['SKL-003'].power > 0, res['SKL-003']);
      ok('cast SKL-015 Guardian\'s Debt: a shield of 12% of her max HP on her', Math.abs(res['SKL-015'].shield - res['SKL-015'].maxHp * .12) <= 2, res['SKL-015']);
      ok('cast SKL-010 Aegis Crack: marks the foe', res['SKL-010'].mark, res['SKL-010']);
      ok('cast SKL-016 Spartan Eclipse: the ultimate\'s 90 s cooldown', res['SKL-016'].cd === 90, res['SKL-016']);
      ok('cast: every attack within its blow\'s spread of beu x tierK x JOB_MUL x .8 x her unit', ['SKL-000', 'SKL-001', 'SKL-012', 'SKL-010', 'SKL-006', 'SKL-016', 'SKL-192'].every((id) => res[id].ratio >= .85 && res[id].ratio <= 1.2), Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.ratio])));
      console.log('      cast', JSON.stringify(res));
    }
    if (want('prims')) {
      // the debt: a member's side (a share of her blows paid away, clamped), the guardian's side (paid, clamped, never under 1 HP)
      const d = await page.evaluate(async () => {
        const g = __g, H = g.hero, D = g.sv4Debt, { DEBT } = await import('/js/skillsv4/prims.js'); g.godmode = false; H.hp = H.maxHp;
        D.owe.clear(); D.issued.clear(); if (g.mageAllies?.S) g.mageAllies.S.shield = null; // (no shield left from Guardian's Debt's cast)
        const bad = D.handle({ k: 'debt', to: 'x', share: .3, time: 5 }, 'stranger'); // (not trusted: not to me, not in my party)
        D.handle({ k: 'debt', share: .9, time: 99 }, 'guard1', true); const o = D.owe.get('guard1');
        const sent0 = D.sent, hp0 = H.hp, taken = g.items.hurt(100, null), lost = hp0 - H.hp, paid = D.sent - sent0;
        D.owe.clear(); D.issued.set('member1', { until: g.time + 10, paid: 0 }); H.hp = H.maxHp;
        const p1 = D.handle({ k: 'pay', amt: 1e9 }, 'member1', true), after1 = H.hp; H.hp = 5; const p2 = D.handle({ k: 'pay', amt: 1e9 }, 'member1', true), after2 = H.hp;
        const stray = D.handle({ k: 'pay', amt: 50 }, 'nobody', true);
        g.godmode = true; H.hp = H.maxHp;
        return { bad, share: o?.share, time: +(o?.until - g.time).toFixed(1), taken: Math.round(taken), lost: Math.round(lost), paid: Math.round(paid), p1, cut1: Math.round(H.maxHp - after1), cap1: Math.round(H.maxHp * DEBT.payCap), p2, after2, stray };
      });
      ok('prims debt: a stranger\'s message is refused; a debt\'s share clamped to .5, its time to 12 s', d.bad === false && d.share === .5 && d.time <= 12, d);
      ok('prims debt: at share .5 half of a blow is paid away to the guardian, half is hers', d.paid > 0 && Math.abs(d.paid - d.taken) <= 1, d);
      ok('prims debt: the guardian pays at most a quarter of her max HP a message, never below 1 HP; a payment for no debt is refused', d.p1 && d.cut1 === d.cap1 && d.after2 >= 1 && d.stray === false, d);
      // the party heal (Mana Bloom's primitive): health over its ticks, and mana
      const h = await page.evaluate(async () => { const g = __g, H = g.hero, { partyHeal } = await import('/js/skillsv4/prims.js'); g.godmode = false; H.hp = Math.round(H.maxHp * .5); H.mp = 0; window.__h = { hp0: H.hp, mp0: H.mp }; return { n: partyHeal(g, { pct: .12, time: 4, every: 1, r: 10, mana: .1, manaTime: 2 }) }; });
      await gwait(page, 4.6);
      const h2 = await page.evaluate(() => { const g = __g, H = g.hero, P = window.__h, out = { healed: +((H.hp - P.hp0) / H.maxHp).toFixed(3), mana: +((H.mp - P.mp0) / H.maxMp).toFixed(3) }; g.godmode = true; H.hp = H.maxHp; return out; });
      ok('prims partyHeal: 12% of her max HP over 4 s (her own regen aside) and 10% of her mana', h.n >= 1 && h2.healed >= .115 && h2.healed <= .2 && h2.mana >= .095, { ...h, ...h2 });
      // the placed trap: springs once when a foe comes in range, never before it is armed, gone after
      const tr = await page.evaluate(async () => {
        const g = __g, { trap } = await import('/js/skillsv4/prims.js'), ents = [], foes = [];
        const c = { t: 0, finished: 0, finish(t) { this.finished = t; }, kit: { add(o, life, fn) { const e = { t: 0, life, fn }; ents.push(e); return e; } }, core: { targets: () => foes.slice() } };
        let fired = 0; const T = trap(c, { x: 0, z: 0 }, { life: 8, r: 1.6, arm: .3, every: .1, fire: () => { fired++; } });
        const step = (dt) => { for (const e of ents) { e.t += dt; if (e.done) continue; if (e.fn(e, 0, dt) === false) e.done = true; } };
        for (let i = 0; i < 2; i++) step(.1); foes.push({ id: 1 }); step(.05); const early = fired; // (not armed yet)
        for (let i = 0; i < 5; i++) step(.1); const once = fired; for (let i = 0; i < 5; i++) step(.1);
        return { early, once, fired, sprung: T.sprung, launched: !!T.ent.launched, finish: c.finished };
      });
      ok('prims trap: not before it is armed, springs once, outlives a cut (launched), the cast waits its life', tr.early === 0 && tr.once === 1 && tr.fired === 1 && tr.sprung && tr.launched && tr.finish >= 8, tr);
    }
    if (want('window')) {
      const w = await page.evaluate(async () => {
        const g = __g, ui = g.ui, v = ui.skillView({}); if (!v) return null;
        const { AUTHORED } = await import('/js/skillsv4/skills/index.js'), { SKILLS_V4 } = await import('/js/skillsv4/index.js'), soon = SKILLS_V4.find((r) => !AUTHORED[r.id] && r.job === 'warrior')?.id;
        const ids = v.branches.flatMap((b) => b.nodes.map((n) => n.id));
        return { mode: v.mode, tabs: v.branches.map((b) => b.id), n: ids.length, allV4: ids.every((id) => /^SKL-\d{3}$/.test(id)), salmon: v.state('SKL-000'), soonId: soon, soon: v.state(soon), learned: v.state('SKL-001'), extra: v.extra.length, soonText: v.stateText(soon), row: v.rowLabel(0), sig: ui.skillViewSig() };
      });
      ok('window: the skills window shows the v4 tree: category tabs, every node an SKL id, Salmon learnt, Bronze Cut learnt, the unbuilt ones (if any) soon', !!w && w.mode === 'tree' && w.tabs.includes('STRIKE') && w.tabs.includes('ULTIMATE') && w.allV4 && w.salmon === 'learned' && w.learned === 'learned' && (w.soonId ? w.soon === 'soon' && w.extra > 0 : w.extra === 0) && /^v4:/.test(w.sig), w); // (once every warrior skill is authored, none is 'soon')
      const opened = await page.evaluate(async () => { __g.ui.onOpenSkills(); for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150)); const n = document.querySelectorAll('#skillwin .snode').length; __g.ui.closeAll?.(); return n; });
      ok('window: it opens and draws its nodes', opened > 0, opened);
    }
    if (want('cast')) {
      // a wizard of job 1 (the stand-in's record): her v4 kit follows, Mana Bloom (party heal + mana) bought and cast
      await freshServer(page, { level: 60, jobs: { mage: { level: 60, exp: 0, tier: 1, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'mage' });
      await page.evaluate(async () => { await window.__B.wear('sa_mag_torch_staff@39'); });
      await gwait(page, 1.5);
      const m = await page.evaluate(async () => {
        const g = __g, H = g.hero; H.addItem('drachma', 1e5); const l = await g.sv4.learn('SKL-126');
        H.cds = {}; H.gcd = 0; H.mp = Math.round(H.maxMp * .5); g.godmode = false; H.hp = Math.round(H.maxHp * .5); const p = g.player; p.skillT = -1;
        window.__m = { hp0: H.hp, mp0: H.mp }; const mp1 = H.mp; const cast = g.castSkillId('SKL-126');
        return { applied: g.sv4.V.applied, learnt: l.ok, cast, cd: H.cds['SKL-126'], spent: mp1 - H.mp };
      });
      await gwait(page, 4.6);
      const m2 = await page.evaluate(() => { const g = __g, H = g.hero, P = window.__m, out = { healed: +((H.hp - P.hp0) / H.maxHp).toFixed(3), mana: +((H.mp - P.mp0) / H.maxMp).toFixed(3) }; g.godmode = true; H.hp = H.maxHp; return out; });
      ok('cast SKL-126 Mana Bloom (a wizard): learnt, cast, about 12% of her health over 4 s and mana back', m.applied === 'mage' && m.learnt && m.cast && m.cd > 0 && m2.healed >= .1 && m2.mana > 0, { ...m, ...m2 });
    }
    ok('on: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
