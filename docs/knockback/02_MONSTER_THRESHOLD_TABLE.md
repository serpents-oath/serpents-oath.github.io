# 02 - Monster threshold table (PROPOSAL, to be play-tested)

Source: `js/knockback.js` (BODIES, RANKS, refHit). Thresholds are absolute damage on ONE resolved hit and are NOT derived from a monster's max HP.
`threshold = round(refHit(level) x body.f x rank.fm)`; `refHit(L) = 11 x lvlGrowth(L) x (1 + .06 (L-1))` is what a level-matched Normal weapon's plain
blow does on a level-matched hero (progress.js weaponDmgRef x pacing.js heroStats power; the same curve the monsters' HP is built on, so it follows the
game's damage curve to level 300). A hit qualifies when `resolved >= threshold`. The monster's level is its own (campaign: its spawn level; online: the
bestiary row's fixed level). A type row may override with `T.kb = {off, th, dist, gap, resist, dur, body}`; none does today.

## Bodies (sorted from the type's own fields by `bodyOf`)
| body | rule | f (x refHit) | slide m | recovery s | immunity window s | resist | moves |
|---|---|---:|---:|---:|---:|---:|---|
| small | height <= 1.25, not heavy | 1.10 | .60 | .20 | .60 | 0 | yes |
| humanoid | everything else | 1.40 | .80 | .24 | .80 | .05 | yes |
| heavy | T.heavy, mimic, stone, or height >= 3.2 | 1.95 | .40 | .28 | 1.10 | .20 | yes |
| flyer | flying | 1.30 | - | .22 | .70 | 0 | no (air recoil from hitreact.js: hitHeavy) |
| stationary | T.turret | 1.30 | - | .20 | .70 | 0 | no |
| boss | T.boss / bossScale / boss / giant | 2.40 | - | .20 | 1.00 | 1 | never (immune; keeps the flash: bossPoise) |

## Ranks (multiply the body; a boss ignores them)
| rank | who | threshold x | extra resist | window x | slide x |
|---|---|---:|---:|---:|---:|
| normal | | 1 | 0 | 1 | 1 |
| elite | `e.elite` | 1.30 | .30 | 1.6 | .8 |
| miniboss | `e.leader` (a group's leader, mlevels.js) | 1.75 | .55 | 2.2 | .65 |

The slide is clamped to 0.55-1.6 m (swing73, Roy 10.11: x1.3, body distances small .8 / humanoid 1.05 / heavy .55; was 0.4-1.2); an explicit skill push (`o.push`) to 2 m. Resistance is a deterministic roll (hash of the monster's name and its count of
qualifying hits), so tests and replays agree.

## Threshold by level (normal rank unless named)
| level | refHit | small | humanoid | heavy | elite humanoid | leader humanoid |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 11 | 12 | 15 | 21 | 20 | 27 |
| 10 | 31 | 34 | 44 | 61 | 57 | 76 |
| 20 | 85 | 94 | 119 | 166 | 155 | 209 |
| 30 | 214 | 236 | 300 | 418 | 390 | 525 |
| 50 | 1193 | 1312 | 1670 | 2327 | 2172 | 2923 |
| 100 | 61908 | 68099 | 86671 | 120720 | 112672 | 151674 |
| 200 | 511594 | 562753 | 716231 | 997608 | 931101 | 1253405 |
| 300 | 3318754 | 3650630 | 4646256 | 6471571 | 6040133 | 8130948 |

Calibration (`tests/knockback.mjs unit`, level 30, 10 percent crit chance, crit x1.75, blow spread +-8 percent): a plain uncritted blow never qualifies for any body;
with crits about 10 percent of plain blows qualify a small or humanoid monster, 3 percent an elite, none a heavy or a leader; a x1.5 finisher qualifies ~95-100
percent of small and humanoid monsters and ~10 percent (finisher crits) of heavy, elite and leaders; one line of a 3-line skill (x1.8 / 3) almost never does, a single
big skill hit (x3) always does. Multi-hit skills test each line alone (the spec), so only a skill that puts its weight into one line knocks back.

## Campaign types and the shared bodies (205 types; level = the spawn's)

- **small** (56): sminthRat, myrmex, teumessianFox, lernaSnake, letoFrog, salamander, spiderling, wildGoat, fieldMole, templeGoose, grainBeetle, polecat, warRooster, badger, toadstool, lynx, stagBeetle, shellHermit, snapTurtle, sandEel, urchinRoller, tideLouse, mantisShrimp, lanternAngler, stingRay, puffer, medusaJelly, reefSquid, seaKrait, spinyLobster, stripedHyena, sunSpider, asp, desertMonitor, scarab, thornyDevil, pardus, marmot, caveOoze, caveOozelet, glowLeech, bloodTick, olm, trapdoorSpider, pitchOoze, caveIsopod, giantLeech, lavaSpawn, emberFrill, fireBeetle, cinderViper, boneAsp, cerberusWhelp, asphodelCreeper, plainsAdder, grassHare
- **humanoid** (67): hound, shade, wolf, boar, skeleton, satyr, crab, serpent, scorpion, stoneSoldier, centaur, thirster, boneHoplite, emberHound, lampad, maenad, dryad, ceryneianHind, lycan, kallikantzaros, basilisk, sphinx, khione, hydraling, empusa, lamia, triton, scyllaPup, polypus, karkinos, telchine, hippocamp, kourai, tripod, enceladusBrood, chimeraWhelp, vrykolakas, gorgonite, boneArcher, heroWraith, arachne, ladonWhelp, orthrus, kouretes, amphisbaena, scolopendra, pythonling, lion, strawWatch, muleKicker, wrecker, jackalRaider, dustWraith, thornPillar, sandSeer, troglodyte, sporeling, kobalos, batrachian, spearHeron, hollowHoplite, tombRobber, eurynomos, roadBandit, banditSlinger, deserter, isleDrowned
- **heavy** (33): mimic, cyclops, krakenArm, marathonBull, arcadianBear, centaurBrute, stoneborn, gegenes, blemmyes, cetusWhelp, laistrygon, khalkotauros, goldenRam, typhonling, minotaurKin, nemean, artemisStag, fiddlerBrute, coralWarden, sandMaw, rockRam, screeGolem, crystalGolem, marshCroc, bogMound, amphoraGolem, bronzeAutomaton, ashSmith, obsidianBrute, diomedesMare, aurochs, mormo, isleCyclops
- **flyer** (31): harpy, lostsoul, erinys, corax, gadfly, strix, gryphon, aethon, boread, seaNettle, siren, keres, nykteris, stymphalian, aristaeusWasp, plunderGull, boneVulture, boneBreaker, frostShade, marshGnat, marshLight, tragicMask, cinderHawk, smokeShade, mourner, miasma, reaper, fetteredShade, locust, isleSquall, isleEcholing
- **stationary** (4): lotusBloom, brambleLash, marshSnapper, hamadryad
- **boss** (14): mb_warrior, mb_archer, mb_rogue, mb_mage_hecate, mb_mage_asclepius, kampe, giant_erymanthos, giant_polyphemos, giant_lykaon, giant_talos, giant_colossus, giant_knight, heifer, isleEcho

## BETA ONLINE bestiary rows (339; fixed level, threshold = the row's own)
Format: `id Llevel threshold`.

### small (77)
```
obFieldRat L1 12   obGrainBeetle L2 14   obHenThief L2 14   obCaveSpider L3 16
obGoose L3 16   osBayPuffer L3 16   obBilly L4 17   osBayJelly L6 22
obMole L7 25   obMyrmex L8 28   osBayRay L10 34   obGraveAsp L11 38
obGraveOoze L13 47   obAsphodel L15 57   osSarSquid L16 63   obBadger L17 70
obCerbWhelp L17 70   obCaveTick L19 85   obMarchSpider L20 94   obLernaSnake L21 103
obLeech L22 113   obLetoFrog L22 113   osSarKrait L22 113   obOlm L23 124
obFox L27 180   obTrapdoor L28 197   osSarAngler L28 197   obHermit L31 258
obSnapTurtle L32 282   obMantis L33 308   osCorPuffer L34 336   osCorRay L40 566
obGlowLeech L42 671   obTayLynx L47 1022   osCorJelly L47 1022   obIsopod L49 1208
obPardus L49 1208   obSandEel L50 1312   obMonitor L51 1426   obPitch L56 2150
osIonSquid L56 2150   obAsclAsp L60 2975   obKrikri L65 4448   osIonKrait L66 4819
osIonAngler L76 10640   osCreRay L86 23213   obEmberOozelet L90 31625   osCreJelly L100 68099
obToadstool L103 73056   obWreckTurtle L104 74777   obWineOoze L109 83922   obSeaIsopod L110 85864
obPanther L111 87845   osCrePuffer L115 96180   obShoreMonitor L116 98370   obBeaver L127 125556
osAegSquid L128 128332   obPeacock L146 188794   osAegKrait L150 205337   obMasticBeetle L166 285736
osAegAngler L170 309947   obScheriaLynx L173 329342   osThrRay L182 394530   osThrJelly L205 620300
obForgeBeetle L210 683381   obForgeTick L213 724096   obLavaSpawn L213 724096   osThrPuffer L226 928686
obSalamander L230 1001988   obEmberFrill L231 1021157   obCinderViper L232 1040676   obMagmaOoze L235 1101394
osOcnSquid L240 1210182   obGorSpider L255 1601777   osOcnKrait L265 1927607   obSnowPardus L270 2113574
osOcnAngler L295 3335059
```

### humanoid (139)
```
obOliveBoar L5 25   obScarecrow L5 25   obOldTusk L6 28   obLaurionMiner L9 39
obMule L9 39   obPanSatyr L9 39   obBacchant L10 44   obFallen L12 54
obHymSatyr L12 54   obParnesWolf L12 54   obGraveHound L13 60   obHeroShade L13 60
obBrauronBoar L14 66   obHeroWraith L14 66   obHighwayman L14 66   obLaurionCentipede L14 66
obParnesWere L15 73   obCrommyonSow L16 81   obEurynomos L17 89   obMarchSatyr L17 89
obMarchWolf L17 89   obIsthWolf L18 98   obSlinger L18 98   obBrigand L19 108
obKerkyonWrestler L19 108   obCorLion L20 119   obCorLycan L20 119   obAsoposLamia L21 131
obEmpusa L23 158   obFrogman L23 158   obHeron L24 174   obHydraling L24 174
obBacchant2 L28 251   obSpartos L28 251   obVrykolakas L28 251   obPhix L30 300
obWrecker L31 328   obDrowned L33 392   obKarkinos L35 467   obKore L37 556
obCorycian L38 606   obPyCultist L39 661   obInkImp L40 720   obPythonBrood L40 720
obScrollThief L41 784   obWarden L42 854   obTelchine L43 929   obElisHind L44 1011
obShipwright L44 1011   obAthlete L46 1197   obCentaur L46 1197   obHelot L46 1197
obExile L48 1415   obGytTriton L50 1670   obKrypteia L50 1670   obTayTusk L51 1815
obDuneWraith L52 1971   obPylRaider L52 1971   obScolo L53 2140   obThessWolf L53 2140
obArgoDeserter L55 2521   obLapith L55 2521   obWitch L57 2968   obCorybant L62 4450
obTrikHoplite L63 4822   obAmphis L66 6133   obKouretes L66 6133   obIdaean L67 6643
obSnakePriestess L67 6643   obMazeCentipede L74 11570   obArachneKin L77 14647   obCorsair L77 14647
obDionLion L78 15842   obPeltast L79 17132   obPhalangite L80 18525   obThraceLycan L80 18525
obRhodSlinger L89 37261   obTelchSorc L90 40250   obRhodKouros L91 43475   obDodonaDryad L104 95171
obEpiTroglo L105 97406   obSelloi L106 99686   obPirate L108 104387   obDionSatyr L110 109281
obNaxMaenad L110 109281   obTyrrhene L113 117001   obSporeGhoul L114 119679   obDrownedGuard L116 125198
obKosHoplite L117 128041   obDelosCrab L120 136918   obGiantBones L121 139996   obMykDrowned L121 139996
obGiantShade L123 146338   obKastWolf L128 163332   obNRHoplite L129 166936   obTrapper L130 170611
obKastVryk L131 174359   obNRScolo L131 174359   obLakeHydra L133 182079   obSamLioness L148 250609
obIceWolf L150 261338   obSamHoplite L150 261338   obSamPriestess L152 272488   obCirceSwine L156 296108
obSuitor L158 308612   obScyllaPup L159 315045   obTeiresias L160 321601   obOrionHound L167 371151
obMasticDryad L168 378780   obChiosLamia L169 386555   obHuntsman L170 394478   obCorfuBoar L172 410779
obOrionScorpion L173 419162   obThornTreant L174 427705   obOarsman L175 436409   obCorfuEmpusa L176 445279
obCorfuGorgon L178 463524   obLesLion L186 543726   obAmazon L188 565715   obAmazPriestess L189 577020
obAmazArcher L190 588537   obMyrina L194 636800   obEnceBrood L233 1349793   obAshWraith L234 1375549
obChimera L236 1428478   obAtlantean L237 1455666   obGorAmph L250 1857417   obGorBasilisk L251 1892374
obPetrified L252 1927963   obStoneSerpent L253 1964193   obGorgonite L254 2001077   obGraeae L256 2076849
obStheno L260 2236748   obFrostMaiden L273 2842418   obHesperid L288 3738342   obHesShade L290 3876699
obLadonWhelp L290 3876699   obGoldSpider L291 3947722   obLadonEldest L295 4244620
```

### heavy (59)
```
obMarathonBull L11 68   obHymCentaur L15 102   obStag L19 151   obPholosCentaur L20 166
obNemeaCub L21 183   obCroc L23 220   obBogMound L26 291   obThebCentaur L29 382
obFiddler L32 500   obCoralWarden L34 596   obParnRam L36 710   obAmphora L37 774
obStoneborn L38 844   obArchivist L45 1533   obElisBear L45 1533   obAurochs L47 1812
obNeleusMare L54 3236   obPelionBear L54 3236   obPelionCent L56 3811   obWarhorse L58 4485
obPindIbex L62 6198   obPindGigas L64 7278   obCretanBull L68 10019   obMinosBull L70 11745
obAsterionKin L76 18861   obMacBear L77 20402   obDaedalus L78 22066   obZakrosGiant L79 23862
obCrystal L81 27897   obDiomedesMare L82 30159   obColossusChild L95 82351   obIsleGoat L100 120720
obIsleCrab L102 126520   obMossborn L108 145396   obPolybotes L118 182383   obCetusWhelp L120 190707
obMillGolem L120 190707   obLakeCroc L129 232518   obBrownBear L131 242857   obIsleCyclops L133 253610
obTunnelWorm L149 356463   obSamCrystal L152 379536   obNeas L154 395672   obPolyphKin L162 466738
obLaistrygon L164 486258   obLesRam L187 772504   obSnowBear L200 997608   obCabeiri L212 1259125
obForgeAuto L214 1308577   obAvalanche L220 1468236   obObsColossus L220 1468236   obTyphonSpawn L240 2145322
obFrostGigas L260 3115470   obPhlegra L276 4182951   obIceCrystal L277 4260252   obBoltCyclops L280 4500518
obGoldRam L285 4930326   obAtlasThrall L292 5599292   obTitanThrall L300 6471571
```

### flyer (59)
```
obOliveCrow L3 18   obGadfly L7 29   obHornet L8 33   obOwl L9 36
obMourner L12 50   obKer L13 55   obParnesHarpy L13 55   obLostSoul L15 68
obBat L16 75   obFettered L16 75   obMiasma L16 75   obEleusisHarpy L18 91
obStrayBird L19 101   obKithGryphon L22 134   obGnat L24 161   obStymBird L25 177
obMarshLight L26 194   obThebCrow L26 194   obBronzeMatron L27 213   obPythiaMask L38 563
obNaupGull L41 728   obInkShade L43 863   obAlphStrix L45 1022   obPlague L61 3812
obTrikStrix L61 3812   obCretanBat L66 5695   obMazeMourner L75 11623   obMazeShade L75 11623
obHeliosHawk L87 29643   obSunShade L92 43601   obOracleDove L100 80480   obAcherusia L105 90448
obAriadne L111 103817   obReefSiren L112 106207   obSilkWasp L113 108644   obMeropsHarpy L115 113668
obKosKer L116 116256   obMykGull L118 121589   obRockSiren L119 124336   obEcholing L127 148384
obNRMourner L128 151665   obNRKer L130 158425   obSquall L130 158425   obReaper L132 165454
obHeraFury L151 247798   obAeolus L160 298630   obBoneBreaker L175 405237   obLesSiren L191 557393
obCinderHawk L211 823379   obLemSmoke L215 889326   obPeakHarpy L240 1430215   obBlizzard L250 1724744
obGorKer L255 1893009   obZeusEagle L271 2544203   obBoread L272 2591374   obOlyGryphon L274 2688259
obOlyFrost L275 2738003   obStormGryphon L280 3000345   obGardenGryphon L289 3534990
```

### stationary (5)
```
obSnapper L25 177   obBramble L102 84346   obVineMaw L108 96931   obLotus L157 280708
obGoldLotus L286 3347283
```
