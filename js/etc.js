// ETC: the names and looks of what the monsters drop (Roy 19.11, the "monster drops v1" files: "an ETC system that will change
// the existing one and make adaptations"; of the ways to apply it he chose "new names on the existing: the existing items get
// the names and the look from the files, and only what is missing is added. Quests, recipes and players' bags are not harmed").
// So no item id, drop table, rate, quest or recipe changes here: this file only says how the existing materials and signature
// trophies are CALLED and DRAWN (monsterdb.js registerItems reads it; the icons are species/kit.js matIcon).
//   COMMON   the shared materials whose family the files name: [he, en, es, icon shape]. Several kinds of body drop each, so
//            the name is the family's own word ("Pelt", not "Wolf Pelt"), as the files' brief asks for a shared material
//   ES       the Spanish names of the materials and trophies that keep their name (every material and trophy has he / en / es)
//   RARE     the files' "identity" item of each species is its existing signature trophy sig_<species>: the word, per family
//            [he, en, es, icon shape]. A trophy reads "<species> <word>" (he: "<word> של <species>", es: "<word> de <species>";
//            monsters have no Spanish names, so the Spanish line carries the name the player sees over the monster)
//   RARE_OF  species id -> its RARE key (from the files' rare item of that species; LIVE_MONSTER_ID_RESOLUTION.csv of the audit)
// A species the files do not list keeps the old "<species> Trophy" and its old icon.
export const COMMON = {
  m_hide: ['פרווה', 'Pelt', 'Pelaje', null], m_feather: ['נוצה', 'Feather', 'Pluma', null], m_scale: ['קשקש', 'Scale', 'Escama', null],
  m_bone: ['שבר עצם', 'Bone Fragment', 'Fragmento de hueso', null], m_horn: ['שבר קרן', 'Horn Shard', 'Esquirla de cuerno', null],
  m_shell: ['שבר קונכייה', 'Shell Piece', 'Trozo de concha', 'shell'], m_chitin: ['שבר שריון', 'Carapace Fragment', 'Fragmento de caparazón', null],
  m_bronze: ['שבר סגסוגת ברונזה', 'Bronze Alloy Fragment', 'Fragmento de aleación de bronce', 'scrap'],
  m_iron: ['שבר סגסוגת ברזל', 'Iron Alloy Fragment', 'Fragmento de aleación de hierro', 'scrap'],
  m_ecto: ['תמצית', 'Essence', 'Esencia', 'essence'], m_fiber: ['סיב עלים', 'Leaf Fiber', 'Fibra de hoja', 'leaf'],
  m_slime: ['שאריות ג׳ל', 'Gel Residue', 'Residuo de gel', 'gel'], m_ember: ['רמץ', 'Cinder', 'Rescoldo', 'cinder'],
  m_crystal: ['רסיס בדולח', 'Crystal Shard', 'Esquirla de cristal', 'crystal'],
};
export const ES = {
  m_fang: 'Colmillo', m_claw: 'Zarpa', m_silk: 'Seda de araña', m_venom: 'Saco de veneno', m_pincer: 'Pinza', m_ash: 'Ceniza volcánica',
  m_stone: 'Esquirla de piedra antigua', m_clay: 'Tiesto pintado', m_spore: 'Sombrero de espora', m_resin: 'Resina', m_ink: 'Tinta de calamar',
  m_pearl: 'Perla', m_coral: 'Coral rojo', m_salt: 'Sal marina', m_sand: 'Arena de vidrio', m_antler: 'Asta', m_cloth: 'Tela raída',
  m_soul: 'Chispa de alma', m_obsidian: 'Obsidiana', m_sulfur: 'Azufre', m_quill: 'Púa', m_eye: 'Ojo brillante',
  // the older hunting spoils (weapons.js ITEMS): quests ask for them by these names, so the names stay
  wolf_pelt: 'Pelaje de lobo', harpy_feather: 'Pluma de arpía', golden_apple: 'Manzana dorada', boar_tusk: 'Colmillo de jabalí',
  serpent_scale: 'Escama de serpiente', minotaur_horn: 'Cuerno del Minotauro', wool: 'Lana', goat_horn: 'Cuerno de cabra', deer_hide: 'Piel de ciervo',
  raw_meat: 'Carne fresca',
  // the pack leaders' family trophies
  lt_farm: 'Marca del rebaño', lt_forest: 'Corona de ramas', lt_beach: 'Concha del rey', lt_sea: 'Perla del arrecife', lt_desert: 'Escarabajo dorado',
  lt_mountain: 'Pluma de la cumbre', lt_cave: 'Corazón de cristal', lt_swamp: 'Ojo del pantano', lt_ruins: 'Laurel antiguo', lt_volcanic: 'Corazón de magma',
  lt_underworld: 'Óbolo de Caronte', lt_plains: 'Brida dorada',
};
export const RARE = {
  pearl: ['פנינת תהום', 'Abyssal Pearl', 'Perla abisal', 'pearl'], venom: ['ארס ססגוני', 'Prismatic Venom', 'Veneno prismático', 'vial'],
  talon: ['ציפורן דורס מוזהבת', 'Gilded Talon', 'Garra dorada', 'talon'], fang: ['ניב עתיק', 'Ancient Fang', 'Colmillo antiguo', 'fang'],
  eye: ['עין החוזה', 'Seer Eye', 'Ojo de vidente', 'eye'], prism: ['ליבה ססגונית', 'Prismatic Core', 'Núcleo prismático', 'crystal'],
  claw: ['טופר שלל', 'Trophy Claw', 'Zarpa de trofeo', 'claw'], seed: ['זרע עתיק', 'Ancient Seed', 'Semilla antigua', 'seed'],
  tusk: ['חט טקסי', 'Ceremonial Tusk', 'Colmillo ceremonial', 'tusk'], horn: ['קרן מלכות', 'Sovereign Horn', 'Cuerno soberano', 'horn'],
  hoof: ['פרסה עתיקה', 'Ancient Hoof', 'Pezuña antigua', 'hoof'], antler: ['קרן צבי מבורכת', 'Blessed Antler', 'Asta bendita', 'antler'],
  seal: ['חותם פיקוד', 'Command Seal', 'Sello de mando', 'seal'], essence: ['תמצית נצח', 'Eternal Essence', 'Esencia eterna', 'essence'],
  core: ['ליבת תופת', 'Infernal Core', 'Núcleo infernal', 'core'], heart: ['לב ססגוני', 'Prismatic Heart', 'Corazón prismático', 'core'],
  sigil: ['סמל מלכות', 'Sovereign Sigil', 'Sigilo soberano', 'tablet'],
};
// a trophy of a species from this level on glows a little (the files' art brief: "high-level variants may have subtle internal glow")
export const GLOW_LV = 100;
const IDS = {
  pearl: 'coralWarden crab fiddlerBrute karkinos seaNettle shellHermit snapTurtle wrecker cetusWhelp hippocamp lanternAngler'
    + ' polypus reefSquid scyllaPup puffer spinyLobster stingRay triton marshSnapper obSnapper obWrecker obHermit obSnapTurtle'
    + ' obFiddler obCoralWarden obKarkinos obGytTriton obArgoDeserter obVineMaw obTyrrhene obDelosCrab obScyllaPup obOarsman'
    + ' obIsleCrab obWreckTurtle obPirate obCetusWhelp osBayPuffer osBayRay osSarSquid osSarAngler osCorPuffer osCorRay'
    + ' osIonSquid osIonAngler osCreRay osCrePuffer osAegSquid osAegAngler osThrRay osThrPuffer osOcnSquid osOcnAngler',
  venom: 'mantisShrimp urchinRoller tideLouse scarab scorpion sunSpider gadfly grainBeetle aristaeusWasp myrmex stagBeetle'
    + ' locust batrachian giantLeech letoFrog marshGnat fireBeetle obGrainBeetle obGadfly obHornet obMyrmex obLeech obLetoFrog'
    + ' obFrogman obGnat obMantis obScolo obMazeCentipede obSilkWasp obTunnelWorm obMasticBeetle obOrionScorpion obForgeBeetle'
    + ' arachne olm bloodTick caveIsopod glowLeech scolopendra trapdoorSpider obLaurionCentipede obCaveTick obMarchSpider'
    + ' obOlm obTrapdoor obGlowLeech obIsopod obArachneKin obSeaIsopod obNRScolo obForgeTick obGorSpider obGoldSpider',
  talon: 'plunderGull siren boneVulture corax warRooster templeGoose strix aethon boread harpy spearHeron stymphalian cinderHawk'
    + ' obHenThief obGoose obOliveCrow obOwl obParnesHarpy obEleusisHarpy obStrayBird obHeron obStymBird obBronzeMatron'
    + ' obThebCrow obNaupGull obAlphStrix obTrikStrix obHeliosHawk obOracleDove obMeropsHarpy obMykGull obRockSiren obSquall'
    + ' obPeacock obAeolus obLesSiren obCinderHawk obZeusEagle obBoread obReefSiren obBoneBreaker obPeakHarpy',
  fang: 'sandEel serpent amphisbaena basilisk desertMonitor jackalRaider asp lycan teumessianFox wolf pythonling plainsAdder'
    + ' ladonWhelp seaKrait hydraling lernaSnake boneAsp cerberusWhelp hound cinderViper salamander obParnesWolf obParnesWere'
    + ' obMarchWolf obGraveAsp obGraveHound obCerbWhelp obIsthWolf obCorLycan obLernaSnake obHydraling obFox obPyCultist'
    + ' obPythonBrood obSandEel obMonitor obThessWolf obAsclAsp obAmphis obSnakePriestess obThraceLycan obShoreMonitor'
    + ' obKastWolf obLakeHydra obOrionHound obSalamander obCinderViper obGorAmph obGorBasilisk obStoneSerpent obLadonWhelp'
    + ' obLadonEldest obIceWolf osSarKrait osIonKrait osAegKrait osOcnKrait emberHound',
  eye: 'blemmyes sphinx kallikantzaros cyclops gegenes laistrygon gorgonite minotaurKin telchine empusa lamia obAsoposLamia'
    + ' obEmpusa obPhix obInkImp obTelchine obPindGigas obAsterionKin obZakrosGiant obTelchSorc obPolybotes obGiantBones'
    + ' obGiantShade obIsleCyclops obLaistrygon obChiosLamia obCorfuEmpusa obCorfuGorgon obGorgonite obStheno obPhlegra'
    + ' obBoltCyclops obAtlasThrall obFrostGigas obTitanThrall kobalos troglodyte obLaurionMiner obIdaean obEpiTroglo'
    + ' obPolyphKin',
  prism: 'dustWraith sandMaw sandSeer thornyDevil screeGolem nemean orthrus amphoraGolem bronzeAutomaton kourai hollowHoplite'
    + ' khalkotauros kouretes stoneSoldier stoneborn tragicMask marshCroc ashSmith obsidianBrute tripod obBat obNemeaCub'
    + ' obCroc obSpartos obAmphora obKore obStoneborn obPythiaMask obWarden obShipwright obArchivist obExile obLapith obWitch'
    + ' obTrikHoplite obCretanBat obKouretes obDaedalus obPhalangite obRhodKouros obColossusChild obMossborn obKosHoplite'
    + ' obMillGolem obLakeCroc obNRHoplite obSamHoplite obSamPriestess obHuntsman obAmazon obAmazPriestess obAmazArcher'
    + ' obMyrina obCabeiri obForgeAuto obObsColossus obPetrified obGraeae obAvalanche nykteris spiderling obCaveSpider erinys'
    + ' lampad',
  claw: 'stripedHyena fieldMole polecat sminthRat arcadianBear lynx badger gryphon pardus marmot lion chimeraWhelp obFieldRat'
    + ' obMole obKithGryphon obBadger obCorLion obElisBear obTayLynx obPardus obPelionBear obMacBear obDionLion obPanther'
    + ' obBeaver obBrownBear obSamLioness obScheriaLynx obLesLion obChimera obSnowPardus obOlyGryphon obGardenGryphon'
    + ' obSnowBear obStormGryphon',
  seed: 'thornPillar strawWatch brambleLash toadstool dryad lotusBloom bogMound asphodelCreeper obScarecrow obAsphodel'
    + ' obBogMound obBramble obToadstool obDodonaDryad obSporeGhoul obLotus obMasticDryad obThornTreant obGoldLotus obHesperid'
    + ' hamadryad sporeling obCorycian',
  tusk: 'boar obOliveBoar obOldTusk obBrauronBoar obCrommyonSow obTayTusk obCirceSwine obCorfuBoar',
  horn: 'marathonBull wildGoat rockRam aurochs goldenRam obBilly obMarathonBull obParnRam obAurochs obPindIbex obKrikri'
    + ' obCretanBull obMinosBull obNeas obLesRam obGoldRam obIsleGoat',
  hoof: 'muleKicker diomedesMare obMule obNeleusMare obWarhorse obDiomedesMare',
  antler: 'artemisStag ceryneianHind grassHare obStag obElisHind',
  seal: 'satyr banditSlinger centaur deserter maenad roadBandit centaurBrute tombRobber obPanSatyr obBacchant obHymSatyr'
    + ' obHighwayman obHymCentaur obMarchSatyr obKerkyonWrestler obPholosCentaur obSlinger obBrigand obBacchant2 obThebCentaur'
    + ' obDrowned obScrollThief obAthlete obCentaur obHelot obKrypteia obPylRaider obPelionCent obCorybant obCorsair obPeltast'
    + ' obRhodSlinger obSelloi obNaxMaenad obDionSatyr obTrapper obSuitor obDrownedGuard',
  essence: 'boneBreaker khione frostShade medusaJelly marshLight boneArcher eurynomos fetteredShade heroWraith keres miasma'
    + ' mourner reaper shade skeleton vrykolakas smokeShade obFallen obMourner obHeroShade obKer obHeroWraith obLostSoul'
    + ' obFettered obMiasma obEurynomos obMarshLight obVrykolakas obInkShade obDuneWraith obPlague obMazeMourner obMazeShade'
    + ' obSunShade obAcherusia obWineOoze obAriadne obKosKer obMykDrowned obKastVryk obEcholing obNRMourner obNRKer obReaper'
    + ' obHeraFury obTeiresias obLemSmoke obAshWraith obAtlantean obGorKer obFrostMaiden obOlyFrost obHesShade obBlizzard'
    + ' osBayJelly osCorJelly osCreJelly osThrJelly caveOoze caveOozelet pitchOoze obGraveOoze obPitch obEmberOozelet'
    + ' obMagmaOoze thirster boneHoplite mimic lostsoul',
  core: 'enceladusBrood emberFrill lavaSpawn typhonling obLavaSpawn obEmberFrill obEnceBrood obTyphonSpawn',
  heart: 'crystalGolem obCrystal obSamCrystal obIceCrystal',
};
// the five kinds whose rows count for their drops alone (monsterdb.js LATE)
const LATE_IDS = { sigil: 'mormo', seal: 'isleDrowned', prism: 'isleSquall isleEcholing', eye: 'isleCyclops' };
export const RARE_OF = {};
for (const T of [IDS, LATE_IDS]) for (const [k, ids] of Object.entries(T)) for (const id of ids.split(' ')) RARE_OF[id] = k;
// a signature trophy's name in the three languages (nm: the species' { he, en }), or null for a species the files do not list
export function sigName(id, nm) {
  const R = RARE[RARE_OF[id]]; if (!R) return null;
  return { he: R[0] + ' של ' + nm.he, en: nm.en + ' ' + R[1], es: R[2] + ' de ' + nm.en, shape: R[3] };
}
