// BETA ONLINE: PARTY DUNGEONS, every line the player reads (he, en, es). Pure (no DOM): tests/dungeons_rules.mjs checks that
// every entry refusal has its line in all three languages and that a refusal names the member.
// The Hebrew speaks without a gender (infinitives, plural), as the online UI does.
const L = (he, en, es) => ({ he, en, es });
export const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

// why the door stays shut (rules.js entryCheck codes, and the server's)
export const ENTRY_TEXT = {
  DUNGEON_UNKNOWN: L('המבוך הזה לא קיים.', 'That dungeon does not exist.', 'Esa mazmorra no existe.'),
  DUNGEON_CLOSED: L('המבוך הזה עוד סגור. הוא ייפתח בעדכון הבא.', 'This dungeon is still sealed. It opens in a coming update.', 'Esta mazmorra sigue sellada. Se abrirá en una próxima actualización.'),
  DUNGEON_OFF: L('המבוכים כבויים כרגע.', 'Dungeons are switched off right now.', 'Las mazmorras están desactivadas ahora.'),
  NOT_LEADER: L('רק ראש הקבוצה יכול להוביל את הקבוצה פנימה.', 'Only the party leader can lead the party in.', 'Solo el líder del grupo puede guiar al grupo dentro.'),
  PARTY_TOO_BIG: L('הקבוצה גדולה מדי: עד {cap} שחקנים במבוך.', 'The party is too big: at most {cap} players in a dungeon.', 'El grupo es demasiado grande: como mucho {cap} jugadores.'),
  MEMBER_LOW: L('{who} ברמה {level}, נמוכה מדי. המבוך הזה לרמות {min}-{max}.', '{who} is level {level}, too low. This dungeon is for levels {min}-{max}.', '{who} es de nivel {level}, demasiado bajo. Esta mazmorra es para niveles {min}-{max}.'),
  MEMBER_HIGH: L('{who} ברמה {level}, גבוהה מדי. המבוך הזה לרמות {min}-{max}.', '{who} is level {level}, too high. This dungeon is for levels {min}-{max}.', '{who} es de nivel {level}, demasiado alto. Esta mazmorra es para niveles {min}-{max}.'),
  MEMBER_OFFLINE: L('{who} לא מחובר/ת כרגע.', '{who} is not online right now.', '{who} no está conectado ahora.'),
  MEMBER_AWAY: L('{who} לא כאן. כל הקבוצה צריכה לעמוד במעגל ליד {npc}.', '{who} is not here. The whole party must stand in the circle by {npc}.', '{who} no está aquí. Todo el grupo debe estar en el círculo junto a {npc}.'),
  MEMBER_BUSY: L('{who} כבר בתוך מבוך אחר.', '{who} is already inside another dungeon.', '{who} ya está dentro de otra mazmorra.'),
  INSTANCE_GONE: L('המבוך הזה כבר נסגר.', 'That dungeon run has already closed.', 'Esa incursión ya se cerró.'),
  INSTANCE_OVER: L('המבוך הזה כבר נגמר.', 'That dungeon run is already over.', 'Esa incursión ya terminó.'),
  NOT_MEMBER: L('אינך ברשימה של המבוך הזה.', 'You are not on this run\'s roster.', 'No estás en la lista de esta incursión.'),
  NOT_IN_CIRCLE: L('צריך לעמוד במעגל ליד {npc} כדי להיכנס.', 'Stand in the circle by {npc} to go in.', 'Ponte en el círculo junto a {npc} para entrar.'),
  SERVICE: L('השרת לא ענה. אפשר לנסות שוב בעוד רגע.', 'The server did not answer. Try again in a moment.', 'El servidor no respondió. Inténtalo de nuevo en un momento.'),
};

export const DX = {
  talk: L('לדבר עם {npc}', 'Talk to {npc}', 'Hablar con {npc}'),
  enter: L('להיכנס', 'Enter', 'Entrar'),
  enterParty: L('להוביל את הקבוצה פנימה ({n})', 'Lead the party in ({n})', 'Guiar al grupo ({n})'),
  enterSolo: L('להיכנס לבד', 'Enter alone', 'Entrar solo'),
  join: L('להצטרף לקבוצה בפנים', 'Join your party inside', 'Unirse al grupo dentro'),
  close: L('סגירה', 'Close', 'Cerrar'),
  levels: L('רמות {min}-{max}', 'Levels {min}-{max}', 'Niveles {min}-{max}'),
  recParty: L('מומלץ: {n} שחקנים', 'Recommended: {n} players', 'Recomendado: {n} jugadores'),
  cap: L('עד {cap} שחקנים · אפשר גם לבד (קשה מאוד)', 'Up to {cap} players · solo allowed (very hard)', 'Hasta {cap} jugadores · solo permitido (muy difícil)'),
  difficulty: L('קושי', 'Difficulty', 'Dificultad'),
  bossIs: L('השומר: {boss}', 'Its keeper: {boss}', 'Su guardián: {boss}'),
  rewards: L('פרס לכל שחקן שהשתתף: ניסיון, דרכמות, שיקויים, שרידים וציוד ברמה {lv} (אפי או אגדי בסיכוי).', 'A reward for every player who took part: EXP, drachmas, potions, relics and gear of level {lv} (a chance of Epic or Legendary).', 'Una recompensa para cada jugador: experiencia, dracmas, pociones, reliquias y equipo de nivel {lv}.'),
  warnings: L('לפני שנכנסים', 'Before you go in', 'Antes de entrar'),
  partyH: L('הקבוצה שלך', 'Your party', 'Tu grupo'),
  solo: L('לבד', 'Alone', 'Solo'),
  here: L('כאן', 'here', 'aquí'),
  away: L('רחוק', 'away', 'lejos'),
  offline: L('לא מחובר', 'offline', 'desconectado'),
  sealed: L('נעול: ייפתח בהמשך', 'Sealed: opens later', 'Sellado: se abrirá más adelante'),
  others: L('מבוכים נוספים', 'Other dungeons', 'Otras mazmorras'),
  opening: L('פותחים את המבוך…', 'Opening the dungeon…', 'Abriendo la mazmorra…'),
  circle: L('מקום ההתכנסות', 'Gathering place', 'Punto de reunión'),
  gatherHint: L('כל הקבוצה עומדת במעגל, וראש הקבוצה מדבר עם {npc}.', 'The whole party stands in the circle, and the leader talks to {npc}.', 'Todo el grupo en el círculo; el líder habla con {npc}.'),
  partyOpened: L('{who} פתח/ה את {name}. דברו עם {npc} כדי להיכנס.', '{who} opened {name}. Talk to {npc} to go in.', '{who} abrió {name}. Habla con {npc} para entrar.'),
  // inside
  objective: L('מטרה', 'Objective', 'Objetivo'),
  winch: L('לסובב את המנוף', 'Turn the winch', 'Girar el torno'),
  winchHeld: L('המנוף מסובב. עוד {n} — מהר!', 'Winch turned. {n} more — quick!', 'Torno girado. ¡Falta(n) {n}, rápido!'),
  winchBack: L('המנוף חזר למקומו. אפשר לנסות שוב (החלון גדל).', 'The winch sprang back. Try again (the window grew).', 'El torno volvió. Inténtalo otra vez (la ventana creció).'),
  sluiceOpen: L('הסכר נפתח! הדרך פנויה.', 'The sluice opens! The way is clear.', '¡La compuerta se abre! El camino está libre.'),
  roomClear: L('החדר נוקה. השער נפתח.', 'The room is clear. The gate opens.', 'La sala está despejada. La puerta se abre.'),
  wave: L('גל {n} מתוך {m}', 'Wave {n} of {m}', 'Oleada {n} de {m}'),
  ready: L('אני מוכן/ה', 'I am ready', 'Estoy listo'),
  readyWait: L('מוכנים: {n}/{m} · השער נפתח בעוד {s} שנ׳', 'Ready: {n}/{m} · the seal opens in {s} s', 'Listos: {n}/{m} · el sello se abre en {s} s'),
  sealOpen: L('חותם השורשים נפתח. לוע השורשים מחכה.', 'The Root Seal opens. Rootmaw awaits.', 'El Sello de Raíces se abre. Fauce de Raíces espera.'),
  gateShut: L('השער ננעל מאחוריכם עד שהקרב ייגמר.', 'The gate locks behind you until the fight is over.', 'La puerta se cierra tras vosotros hasta que acabe la lucha.'),
  wipe: L('כל הקבוצה נפלה. לוע השורשים חוזר למאורה. נסו שוב!', 'The whole party has fallen. Rootmaw returns to its lair. Try again!', 'Todo el grupo ha caído. Fauce de Raíces vuelve a su guarida. ¡Otra vez!'),
  rise: L('קמת ליד חותם השורשים. אפשר לחזור לקרב.', 'You rise by the Root Seal. You may rejoin the fight.', 'Te levantas junto al Sello de Raíces. Puedes volver a la lucha.'),
  exposed: L('הליבה חשופה! הכו עכשיו!', 'Its core is exposed! Strike now!', '¡Su núcleo está expuesto! ¡Golpea ya!'),
  stunned: L('נתקע!', 'Stuck!', '¡Atascado!'),
  phase: L('שלב {n}', 'Phase {n}', 'Fase {n}'),
  enraged: L('משתולל', 'Enraged', 'Enfurecido'),
  wrath: L('זעם גובר', 'Growing wrath', 'Ira creciente'),
  victory: L('ניצחון!', 'Victory!', '¡Victoria!'),
  waitServer: L('מאמתים את הניצחון…', 'Confirming the victory…', 'Confirmando la victoria…'),
  claim: L('לפתוח את מטמון הכסף', 'Open the silver cache', 'Abrir el alijo de plata'),
  rewardH: L('הפרס שלך', 'Your reward', 'Tu recompensa'),
  rewardNote: L('כל שחקן מקבל פרס משלו, פעם אחת.', 'Every player gets a reward of their own, once.', 'Cada jugador recibe su propia recompensa, una vez.'),
  rewardAgain: L('את הפרס הזה כבר לקחת.', 'You already took this reward.', 'Ya tomaste esta recompensa.'),
  rewardNone: L('לא היית בקרב בזמן הניצחון, אז אין פרס הפעם.', 'You were not in the fight at the victory, so no reward this time.', 'No estabas en la lucha en la victoria: esta vez no hay recompensa.'),
  rewardPending: L('פרס ממבוך קודם חיכה לך: הוא בתיק.', 'A reward from an earlier run was waiting for you: it is in your satchel.', 'Te esperaba una recompensa de una incursión anterior: está en tu bolsa.'),
  exp: L('{n} ניסיון', '{n} EXP', '{n} EXP'),
  drachma: L('{n} דרכמות', '{n} drachmas', '{n} dracmas'),
  leave: L('לצאת מהמבוך', 'Leave the dungeon', 'Salir de la mazmorra'),
  leaveSure: L('לצאת? אפשר לחזור פנימה עוד {s} שנ׳ (חיבור שנפל).', 'Leave? You can come back in for {s} s (a dropped connection).', '¿Salir? Puedes volver durante {s} s.'),
  back: L('חזרת למבוך.', 'You are back in the dungeon.', 'Has vuelto a la mazmorra.'),
  failed: L('המבוך נסגר (זמן רב מדי בלי תנועה).', 'The dungeon closed (too long without progress).', 'La mazmorra se cerró (demasiado tiempo sin avanzar).'),
  local: L('(מצב מקומי: השרת לא זמין, ההתקדמות נשמרת רק בדף הזה)', '(local mode: the server is not available, progress is kept in this page only)', '(modo local: el servidor no está disponible)'),
};
// the room names on the tracker
export const ROOM = {
  entry: L('הכניסה למכרה', 'The mine mouth', 'La boca de la mina'),
  hall: L('אולם הכורים', 'The Miners\' Hall', 'La Sala de los Mineros'),
  sluice: L('חדר הסכר', 'The Sluice', 'La Compuerta'),
  overseer: L('מחצבת המשגיח', 'The Overseer\'s Quarry', 'La Cantera del Capataz'),
  gate: L('חותם השורשים', 'The Root Seal', 'El Sello de Raíces'),
  arena: L('המאורה', 'The Lair', 'La Guarida'),
  reward: L('מטמון הכסף', 'The Silver Cache', 'El Alijo de Plata'),
  // dungeon 4: the Drowned Reliquary of Helike
  h_stair: L('המדרגות הטבועות', 'The Drowned Stair', 'La Escalera Ahogada'),
  h_streets: L('הרחובות השקועים', 'The Sunken Streets', 'Las Calles Hundidas'),
  h_locks: L('שערי הגאות', 'The Tide Locks', 'Las Esclusas de la Marea'),
  h_strategos: L('חצר הסטרטגוס', 'The Strategos\' Court', 'El Patio del Estratego'),
  h_seal: L('חותם המקדש', 'The Temple Seal', 'El Sello del Templo'),
  h_temple: L('מקדש פוסידון הליקוניוס', 'The Temple of Poseidon Helikonios', 'El Templo de Poseidón Helikonios'),
  h_vault: L('ארון השרידים', 'The Reliquary', 'El Relicario'),
  // dungeon 5: the Starfall Abyss
  s_rift: L('שפת השבר', 'The Rift\'s Edge', 'El Borde de la Grieta'),
  s_isles: L('האיים הנסחפים', 'The Drifting Isles', 'Las Islas a la Deriva'),
  s_orrery: L('האורררי', 'The Orrery', 'El Planetario'),
  s_shade: L('משמרת אסטריה', 'Asteria\'s Watch', 'La Vigilia de Asteria'),
  s_gate: L('שער השבר', 'The Rift Gate', 'La Puerta de la Grieta'),
  s_throne: L('הכס השבור', 'The Broken Throne', 'El Trono Roto'),
  s_hoard: L('אוצר הכוכבים', 'The Star Hoard', 'El Tesoro Estelar'),
};
export const say = (o, lang = 'en') => (o ? o[lang] ?? o.en ?? '' : '');
// a refusal as she reads it: the code's line with the member's name and the dungeon's levels
export function entryLine(code, r = {}, d = null, lang = 'en', npc = '') {
  const T = ENTRY_TEXT[code] || ENTRY_TEXT.SERVICE;
  return fill(say(T, lang), { who: r.who ?? '', level: r.level ?? '', min: d?.lv?.min ?? '', max: d?.lv?.max ?? '', cap: r.cap ?? 8, npc });
}
