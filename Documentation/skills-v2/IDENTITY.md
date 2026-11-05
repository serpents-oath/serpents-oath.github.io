# Skills v2 — identity of the 20 jobs

This file covers each job's fantasy, role, strengths, weaknesses, signature mechanic and VFX language. Job names are the game's own (`js/online/jobs.js TIER_NAME`).

- **Class language.** Each class has one visual language (`js/skillsv2/catalog/common.js CLASS_LOOK`). Each tier adds to it along the curve in `JOB_ACCENT`:
  - tier 1: small, clean, one layer;
  - tiers 2-3: a signature colour, then mechanic glyphs (marks, stacks);
  - tier 4: a secondary element;
  - tier 5: a finale palette, layered but readable.
- **Buff looks.** On the character, buffs use the 12 kinds of `js/skillsv2/buffvfx.js`. No two buffs of one job share a look from tier 2 on (validated).
- **Where skills come from.** Every job has 8 core skills (the wizard has 7 + 7), one mobility move from its quest and, from tier 2, one ultimate from its trial.

| Class | Palette | Material | Motion | Sound |
|---|---|---|---|---|
| Warrior | bronze, blood red, bone, earth | hammered bronze, dust, hot sparks | grounded, heavy follow-through, shockwaves along the ground | bronze clang, stone crack, low drum |
| Rogue | violet, night, venom green, silver | violet-black smoke, venom drops, silver glints | quick, snapping, afterimages, odd angles | steel whisper, cloth snap, hiss |
| Archer | gold, moon silver, leaf green | gold and silver arrows, wind lines, star glints | poised draw, clean release, shoulder recoil | string twang, fletching whistle, thock |
| Wizard | violet arcana with an element; gold-green for Asclepius | sigils, element bursts, serpent coils | gestures, floating sigils, gather then release | glass chime, hum, crackle, choir (support) |

---

## Warrior — the front line: holds foes, soaks damage, keeps the party standing

### 1. Hoplite (10-39)
- **Fantasy:** the citizen-soldier of the phalanx. Spear, round shield, discipline.
- **Role:** tank / bruiser.
- **Strengths:** reach, a counter (Riposte), the first taunt (Challenge), Sunder on its targets.
- **Weaknesses:** slow to move; little AoE beyond Prometheus' Arc.
- **Signature mechanic:** **Sunder.** Thrusts and bashes stack armour break, and Groundbreaker rewards a stacked foe.
- **VFX:** bronze spear-lines, a dust ring at each step, plate bands (Skin of Stone) and a ward ring (Challenge).

### 2. Myrmidon (40-79)
- **Fantasy:** Achilles' warband. Drilled, fast, fighting as one.
- **Role:** bruiser with control.
- **Strengths:** combos, wide cleaves, the warband charge, a party power cry.
- **Weaknesses:** needs to stay in melee; its burst sits behind its Momentum build.
- **Signature mechanic:** **Momentum.** Drill beats add stacks (max 3) that power Cleave and Spear.
- **VFX:** the first signature colour (Myrmidon blue-bronze), shield walls (ward ring), war-cry flames.
- **Ultimate:** Shield of Achilles, a party shield.

### 3. Polemarch (80-149)
- **Fantasy:** the war-leader who commands the field.
- **Role:** zone control / support tank.
- **Strengths:** control lines (Colossus, Scythe), banners that heal (Spirits of Marathon), Order to Strike to focus the party.
- **Weaknesses:** low personal damage; its banners anchor it to ground.
- **Signature mechanic:** **Command.** Order to Strike marks a foe, the party deals more to it, and Polemarch's Verdict cashes in taunted and ordered foes.
- **VFX:** standard banners, ground glyphs in bronze, rising motes from Marathon.
- **Ultimate:** Gate of Tartarus (a zone).

### 4. Champion of Ares (150-199)
- **Fantasy:** the god of war's favourite. Bloodthirsty and unbreakable.
- **Role:** sustain bruiser / burst.
- **Strengths:** lifesteal and regen (Blood of Ares), counters, three bursts.
- **Weaknesses:** must take hits to stay alive; weak at range (Blood Crescent only).
- **Signature mechanic:** **Wrath.** Hits taken and dealt feed Wrath, and Wrath powers the bursts and the ultimate.
- **VFX:** the secondary element is blood red. Fury flames, a shell dome (Titan Guard), haste streaks (Bloodrush).
- **Ultimate:** Wrath of Ares, orbiting blades.

### 5. Heir of Heracles (200-300)
- **Fantasy:** the hero of the Twelve Labours. Club, lion hide, impossible strength.
- **Role:** all-round frontline.
- **Strengths:** grapples and swaps, a thrown pillar, a ring of spears, a party rally.
- **Weaknesses:** long casts on its bursts; few escapes.
- **Signature mechanic:** **Break.** Club, Pillar and Grapple fill a foe's Break meter (`synergy.js`), and a broken foe takes the Labours.
- **VFX:** the finale palette is gold and lion-tawny. A thorn ring (Nemean Hide), a halo crown (Rally).
- **Ultimate:** The Twelve Labours, a 12-strike sequence.

## Rogue — the assassin: poison, position, the kill on one target

### 1. Thief (10-39)
- **Fantasy:** the street-knife of the agora.
- **Role:** melee DPS.
- **Strengths:** backstab from behind, a poison zone, fog to break aggro.
- **Weaknesses:** fragile, and weak from the front.
- **Signature mechanic:** **Expose.** Hitting from behind or out of fog exposes a foe for the next hit.
- **VFX:** violet smoke and green venom drops; shadow wisps (Slip Away).

### 2. Shadowrunner (40-79)
- **Fantasy:** a runner of the shadow roads.
- **Role:** burst DPS.
- **Strengths:** shadowsteps, spider-thread control, Venom that builds.
- **Weaknesses:** must keep stacks up; poor sustain.
- **Signature mechanic:** **Venom stacks.** Coated Blades and Viper's Brand stack Venom, and Black-Ichor Rupture bursts it.
- **VFX:** the first signature colour, ichor black-green. Afterimages, orbiting venom orbs.
- **Ultimate:** Hermes' Heist, a chain-dash.

### 3. Nyx Assassin (80-149)
- **Fantasy:** a priest-killer of the night goddess.
- **Role:** executioner.
- **Strengths:** marks, stealth openers, executes under 30%.
- **Weaknesses:** little AoE; slow to start without stealth.
- **Signature mechanic:** **Mark + Execute.** Nyx's Seal marks a foe, and Night's Verdict executes marked foes for more.
- **VFX:** star-flecked night, mark glyphs over foes, shadow wisps.
- **Ultimate:** Night of Nyx, a darkness zone.

### 4. Shade of Erebus (150-199)
- **Fantasy:** a killer who leaves shades of itself behind.
- **Role:** burst DPS / evasive tank.
- **Strengths:** a mirror double, triple steps, a petrifying gaze.
- **Weaknesses:** must build shades before it bursts.
- **Signature mechanic:** **Shades.** Strikes and dashes leave shades that echo the next hit, and Soul Sever spends them.
- **VFX:** the secondary element is Erebus grey-blue. Echoing silhouettes, a ward ring (Mirror Double).
- **Ultimate:** Legion of Erebus, summoned shades.

### 5. Hand of Hermes (200-300)
- **Fantasy:** the god of thieves' own hand. Speed, theft, time.
- **Role:** sustained DPS / support.
- **Strengths:** steals buffs (Theft from the Gods), slows time, party haste.
- **Weaknesses:** individually weaker hits; needs targets with buffs to steal.
- **Signature mechanic:** **Theft.** It steals a foe's blessing or power for itself, and Time Dilation slows the field.
- **VFX:** the finale palette is winged silver and caduceus gold, with haste streaks.
- **Ultimate:** Void of Erebus.

## Archer — range and precision: the best against one target, bosses above all

### 1. Hunter (10-39)
- **Fantasy:** a woodland hunter with a self bow.
- **Role:** ranged DPS.
- **Strengths:** clean single-target shots, Hunter's Mark, a snare.
- **Weaknesses:** little AoE; weak once foes reach melee (Backstep Shot is its one peel).
- **Signature mechanic:** **The Mark.** A marked foe takes more from every arrow, and Heartseeker crits it.
- **VFX:** crisp gold lines and feather sparks; orbiting ember orbs (Ember Arrows).

### 2. Scythian Archer (40-79)
- **Fantasy:** the steppe horse-archer.
- **Role:** mobile DPS / zone.
- **Strengths:** charged Power Shot, shooting while moving (Parthian), arrow rain, caltrops.
- **Weaknesses:** long charges; its zones are weak on a single boss.
- **Signature mechanic:** **Charge and move.** Charged shots break, and moving shots keep it out of reach.
- **VFX:** the first signature colour, steppe ochre. Wind lines, a reticle (Steady Aim).
- **Ultimate:** Artemis' Moonvolley.

### 3. Artemis' Huntsman (80-149)
- **Fantasy:** a hunter sworn to the moon goddess.
- **Role:** pet / trap DPS.
- **Strengths:** the hound, nets, silver traps, weak points.
- **Weaknesses:** set-up time; low burst.
- **Signature mechanic:** **Weak points.** Huntress' Eye and Silver Trap open a weak point, which the hound and Sandglass exploit.
- **VFX:** moon silver, crescents, hound spirit.
- **Ultimate:** Wild Hunt of Artemis, a summon.

### 4. Eye of Apollo (150-199)
- **Fantasy:** the sun god's marksman.
- **Role:** crit DPS / support.
- **Strengths:** beams, lightning, crits, a party laurel.
- **Weaknesses:** must hold still to channel Apollo's Ray.
- **Signature mechanic:** **Sunlight and crits.** Solar Brand and Sunflare raise crit, and the ray rewards it.
- **VFX:** the secondary element is sunlight gold-white, with a halo crown (Laurel Wreath).
- **Ultimate:** Orion's Hunt, a beam.

### 5. Starhunter (200-300)
- **Fantasy:** the hunter written into the stars.
- **Role:** boss killer.
- **Strengths:** six bursts, constellations that link shots, the Primordial Shot.
- **Weaknesses:** almost no control; long charges.
- **Signature mechanic:** **Constellations.** Marked by the Stars links foes, and star arrows travel the links.
- **VFX:** the finale palette is starfield blue with white-gold. Haste streaks, orbiting runes.
- **Ultimate:** The Twins' Hunt.

## Wizard — the most flexible class: a Damage path (Hecate) and a Support path (Asclepius) each tier, 7 + 7

The Path Oath at tier 2 sets her **major** path. The major path picks which variant of the job's one ultimate she gets and which title she carries. Points may be spent across both paths, so hybrid builds work (TREE.md).

### 1. Acolyte of Hecate (10-39)
- **Fantasy:** a first initiate of the crossroads goddess.
- **Role:** caster / healer.
- **Damage path:** ember, frost, static, stone and the fireball.
- **Support path:** Holy Heal, Renewing Light, Mana Ward, Athena's Blessing, Purifying Water, Aegis Sigil, Hecate's Lantern.
- **Strengths:** element variety; the first heals and shields.
- **Weaknesses:** fragile; slow casts.
- **Signature mechanic:** **Elements.** Chill, burn and shock each answer a different foe; on the Support path, heal-over-time and wards.
- **VFX:** violet arcana with the element's colour. Shell dome (Mana Ward), rise motes (Renew), orbit runes (Athena), ward ring (Aegis).

### 2. Magos / Healer (40-79)
- **Damage path:** elemental resonance. Meteor, blizzard, lightning, ring of ice, comet.
- **Support path:** mending. Touch, Coil, Aegis, Prophecy, Dome of Helios, Winged Sandals, Dispel.
- **Signature mechanic:** **Resonance.** Two elements on one foe react (`synergy.js` reactions). On the Support path, tethers that heal and ward.
- **Weaknesses:** long casts on its zones; the heals need line of sight.
- **VFX:** the first signature colour, prism white. Haste streaks (Sandals).
- **Ultimate:** Dragonwake (damage) or Hera's Grace (support).

### 3. Theurge / Hierophant (80-149)
- **Damage path:** constructs and rituals. Storm Cage, Ice Tomb, Meteor Anvil, Gravity Well, Arcane Familiar, Overload.
- **Support path:** sanctuaries. Holy Lance, Rise of the Phoenix, Gaia, Phoenix Blood, Elysian Mantle, Healing Spring, Kronos' Stillness.
- **Signature mechanic:** **Constructs and sanctuaries.** Placed things that work on their own.
- **Weaknesses:** whatever it places can be walked out of.
- **VFX:** glyph circles, a halo crown, a ward ring.
- **Ultimate:** Leviathan's Crownfall or Staff of Asclepius.

### 4. Herald of Hecate / Hand of Asclepius (150-199)
- **Damage path:** torches and hellfire. Brand, Frostfall, Column, Obsidian Maw, Rupture, Hecate's Torches, Stasis.
- **Support path:** time and song. Paean, Helios' Chariot, Chronos Guard, Song of the Muse, Breath of Asclepius, Solar Bulwark, Celestial Furnace.
- **Signature mechanic:** **Torches and time.** Summoned torches burn; Chronos rewinds damage.
- **Weaknesses:** channels (Paean, Muse) leave it open.
- **VFX:** the secondary element is torch fire and solar gold. Fury flames, a halo crown.
- **Ultimate:** Three Faces of Hecate.

### 5. Voice of Chaos / Herald of Elysium (200-300)
- **Damage path:** Primordial Flame, Absolute Zero, Zeus' Judgment, Chaos Rift, Convergence, Unmaking, Spell Echo.
- **Support path:** Light of Judgment, Panacea, Solar Flare, Gift of Hebe, Eternal Aegis, Elysian Fields, Serpent of Asclepius.
- **Signature mechanic:** **Convergence / Elysium.** All elements at once on the Damage path; on the Support path, a field where the party cannot fall.
- **Weaknesses:** the highest mana costs in the game.
- **VFX:** the finale palette is chaos violet-black with every element, and Elysian gold-white.
- **Ultimate:** Titanomachy or Elysium's Judgment.
