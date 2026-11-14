// BETA ONLINE Phase I: the social windows' words, Hebrew and English (the Hebrew speaks without a gender, as the online
// UI does), and what each server code says to the player.
import { t } from '../../i18n.js';
import { errorText as baseError } from '../messages.js';

const L = (he, en) => ({ he, en });
export const S = {
  party: L('פארטי', 'Party'), guild: L('גילד', 'Guild'), friends: L('חברים', 'Friends'),
  close: L('סגירה', 'Close'), namePh: L('שם הדמות', 'Character name'),
  invite: L('להזמין', 'Invite'), add: L('להוסיף', 'Add'), addFriend: L('הוספת חבר לפי שם', 'Add a friend by name'),
  inviteParty: L('הזמנה לפארטי לפי שם', 'Invite to the party by name'), inviteGuild: L('הזמנה לגילד לפי שם', 'Invite to the guild by name'),
  leave: L('לעזוב', 'Leave'), leaveParty: L('לעזוב את הפארטי', 'Leave party'), leaveGuild: L('לעזוב את הגילד', 'Leave guild'),
  disband: L('לפרק', 'Disband'), disbandParty: L('לפרק את הפארטי', 'Disband party'), disbandGuild: L('לפרק את הגילד', 'Disband guild'),
  kick: L('להוציא', 'Kick'), remove: L('להסיר', 'Remove'), promote: L('להעביר הובלה', 'Make leader'), makeOfficer: L('למנות לקצין', 'Make officer'), makeMember: L('להחזיר לחבר', 'Make member'),
  leader: L('מוביל', 'Leader'), officer: L('קצין', 'Officer'), member: L('חבר', 'Member'),
  online: L('מחובר', 'Online'), offline: L('לא מחובר', 'Offline'), elsewhere: L('באזור אחר', 'Elsewhere'), you: L('את/ה', 'You'),
  lv: L('רמה', 'Lv'), members: L('{n} חברים', '{n} members'), sure: L('בטוח?', 'Sure?'),
  noParty: L('אין פארטי עדיין. אפשר להזמין מישהו לפי שם, או בקליק ימני על שחקן.', 'No party yet. Invite someone by name, or right-click a player.'),
  createParty: L('לפתוח פארטי', 'Create party'),
  partyMade: L('נפתח פארטי. עכשיו אפשר להזמין אליו.', 'Party created. Now invite people to it.'),
  partyBonus: L('EXP משותף: כל הריגה מתחלקת בין {n} שכאן, עם בונוס של ‎+{p}%.', 'Shared EXP: each kill is split between the {n} here, with a +{p}% bonus.'),
  partyAlone: L('EXP משותף: בונוס של 4% על כל חבר נוסף באותו אזור.', 'Shared EXP: a 4% bonus for every other member in the same zone.'),
  noGuild: L('עוד אין גילד. מנהל הגילדות באלאיה מקים גילד תמורת {fee} דרכמות.', 'Not in a guild yet. The Guild Master in Elaia founds one for {fee} drachmas.'),
  noFriends: L('עוד אין חברים ברשימה. אפשר להוסיף לפי שם, או בקליק ימני על שחקן.', 'No friends yet. Add someone by name, or right-click a player.'),
  invitesIn: L('הזמנות', 'Invites'), requestsIn: L('בקשות חברות', 'Friend requests'), pending: L('ממתין', 'Pending'), cancel: L('לבטל', 'Cancel'),
  accept: L('לקבל', 'Accept'), decline: L('לסרב', 'Decline'),
  invParty: L('הזמנה לפארטי מ־{name}', '{name} invites you to a party'),
  invGuild: L('הזמנה לגילד {guild} מ־{name}', '{name} invites you to the guild {guild}'),
  invFriend: L('בקשת חברות מ־{name}', '{name} wants to be friends'),
  sentParty: L('הזמנה לפארטי נשלחה ל־{name}.', 'Party invite sent to {name}.'),
  sentGuild: L('הזמנה לגילד נשלחה ל־{name}.', 'Guild invite sent to {name}.'),
  sentFriend: L('בקשת חברות נשלחה ל־{name}.', 'Friend request sent to {name}.'),
  nowFriends: L('{name} עכשיו ברשימת החברים.', '{name} is now your friend.'),
  joinedParty: L('הצטרפות לפארטי.', 'You joined the party.'), joinedGuild: L('הצטרפות לגילד {guild}.', 'You joined the guild {guild}.'),
  guildMade: L('הגילד {name} נוסד!', 'The guild {name} is founded!'), emblemSaved: L('הסמל נשמר.', 'Emblem saved.'),
  editEmblem: L('לצייר את הסמל', 'Draw the emblem'), rankOf: L('הדרגה שלך: {r}', 'Your rank: {r}'),
  // right-click menu
  mParty: L('הזמנה לפארטי', 'Invite to party'), mGuild: L('הזמנה לגילד', 'Invite to guild'), mFriend: L('הוספת חבר', 'Add friend'),
  // the guild master
  gmName: L('מנהל הגילדות', 'Guild Master'), gmLabel: L('מנהל הגילדות', 'Guild Master'),
  gmHello: L('גילד מאחד גיבורים תחת שם וסמל אחד. רוצים להקים אחד משלכם? זה עולה {fee} דרכמות.', 'A guild binds heroes under one name and one emblem. Want to found your own? It costs {fee} drachmas.'),
  gmMember: L('הסמל של {guild} נראה טוב על הכתפיים שלכם. איך אפשר לעזור?', 'The emblem of {guild} sits well on you. How can I help?'),
  gmCreate: L('להקים גילד ({fee} דרכמות)', 'Create a guild ({fee} drachmas)'), gmWhat: L('מה זה גילד?', 'What is a guild?'), gmBye: L('להתראות', 'Farewell'),
  gmOpen: L('לפתוח את חלון הגילד', 'Open the guild window'),
  gmExplain: L('חברי גילד רואים זה את זה ברשימה אחת, עם הסמל ליד השם מעל הראש. המוביל מזמין, ממנה קצינים ומחליט על הסמל. הגילד נפתח מ־G.', 'Guild members share one roster, with the emblem beside the name over their heads. The leader invites, names officers and keeps the emblem. Open it with G.'),
  // the founding window and the emblem editor
  foundTitle: L('הקמת גילד', 'Found a guild'), emblemTitle: L('סמל הגילד', 'Guild emblem'),
  gName: L('שם הגילד', 'Guild name'), gNameHint: L('3 עד 16 תווים: אותיות, ספרות, רווח או _', '3 to 16 characters: letters, digits, space or _'),
  fee: L('מחיר: {fee} דרכמות', 'Fee: {fee} drachmas'), have: L('יש לך: {n}', 'You have: {n}'),
  found: L('להקים את הגילד', 'Found the guild'), saveEmblem: L('לשמור את הסמל', 'Save emblem'),
  brush: L('מכחול', 'Brush'), eraser: L('מחק', 'Eraser'), fill: L('מילוי', 'Fill'), clear: L('לנקות הכול', 'Clear'), undo: L('לבטל צעד', 'Undo'),
  size: L('עובי', 'Size'), preview: L('כך זה ייראה', 'Preview'), drawHint: L('מציירים בעכבר על הרשת. קליק ימני מוחק.', 'Draw on the grid with the mouse. Right-click erases.'),
  emptyEmblem: L('צריך לצייר משהו בסמל.', 'Draw something in the emblem first.'),
  colors: L('צבעים', 'Colours'),
};

// tiny "{a}" filler, then the language
export const fmt = (o, v = {}) => t(o).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

const ERR = {
  NO_SUCH_NAME: L('אין דמות בשם הזה.', 'No character has that name.'),
  SELF: L('זו הדמות שלך.', "That's you."),
  NOT_LEADER: L('רק המוביל יכול לעשות את זה.', 'Only the leader can do that.'),
  NOT_ALLOWED: L('הדרגה שלך לא מאפשרת את זה.', 'Your rank does not allow that.'),
  NOT_IN_PARTY: L('אין לך פארטי.', 'You are not in a party.'), NOT_IN_GUILD: L('אין לך גילד.', 'You are not in a guild.'),
  NOT_A_MEMBER: L('הדמות הזאת לא חברה בקבוצה.', 'That character is not a member.'),
  ALREADY_MEMBER: L('הדמות הזאת כבר אצלכם.', 'They are already with you.'),
  ALREADY_IN_PARTY: L('כבר יש לך פארטי. צריך לעזוב אותו קודם.', 'You are already in a party. Leave it first.'),
  TARGET_IN_PARTY: L('הדמות הזאת כבר בפארטי אחר.', 'They are already in another party.'),
  ALREADY_IN_GUILD: L('כבר יש לך גילד.', 'You are already in a guild.'),
  TARGET_IN_GUILD: L('הדמות הזאת כבר בגילד אחר.', 'They are already in another guild.'),
  PARTY_FULL: L('הפארטי מלא: עד 8 חברים.', 'The party is full: at most 8.'), GUILD_FULL: L('הגילד מלא.', 'The guild is full.'),
  INVITE_GONE: L('ההזמנה כבר לא בתוקף.', 'That invite is no longer valid.'),
  TOO_MANY_INVITES: L('יותר מדי הזמנות ממתינות. כדאי לחכות קצת.', 'Too many invites waiting. Wait a little.'),
  ALREADY_FRIENDS: L('אתם כבר חברים.', 'You are already friends.'), NOT_FRIENDS: L('הדמות הזאת לא ברשימת החברים.', 'They are not on your friends list.'),
  FRIENDS_FULL: L('רשימת החברים מלאה.', 'Your friends list is full.'),
  GUILD_NAME_TAKEN: L('יש כבר גילד בשם הזה.', 'A guild already has that name.'),
  'GUILD_NAME_INVALID:EMPTY': L('צריך לתת לגילד שם.', 'Give the guild a name.'),
  'GUILD_NAME_INVALID:LENGTH': L('שם גילד: 3 עד 16 תווים.', 'Guild names are 3 to 16 characters.'),
  'GUILD_NAME_INVALID:SPACES': L('בלי רווח או _ בהתחלה, בסוף או פעמיים ברצף.', 'No space or _ at the start, at the end or twice in a row.'),
  'GUILD_NAME_INVALID:CHARS': L('רק אותיות (עברית או אנגלית), ספרות, רווח ו־_.', 'Only letters (Hebrew or English), digits, space and _.'),
  'GUILD_NAME_INVALID:NO_LETTER': L('צריכה להיות בשם לפחות אות אחת.', 'The name needs at least one letter.'),
  'GUILD_NAME_INVALID:RESERVED': L('השם הזה שמור. אפשר לבחור שם אחר.', 'That name is reserved. Choose another one.'),
  NOT_ENOUGH_DRACHMA: L('אין מספיק דרכמות.', 'Not enough drachmas.'),
  EMBLEM_INVALID: L('הסמל לא תקין.', 'That emblem is not valid.'), EMBLEM_TOO_LARGE: L('הסמל גדול מדי.', 'That emblem is too large.'),
  LEADER_MUST_TRANSFER: L('קודם צריך להעביר את ההובלה לחבר אחר, או לפרק את הגילד.', 'Hand the lead to another member first, or disband the guild.'),
  RANK_INVALID: L('דרגה לא מוכרת.', 'Unknown rank.'),
  NOT_FOUND: L('הדמות הזאת לא נמצאה בשרת.', 'This character was not found on the server.'),
  NO_CHARACTER: L('צריך להיכנס עם דמות מקוונת.', 'Enter the world with an online character first.'),
};
export function socialError(e) {
  const code = typeof e === 'string' ? e : e?.code || 'UNEXPECTED';
  if (ERR[code]) return t(ERR[code]);
  if (code.startsWith('GUILD_NAME_INVALID')) return t(ERR['GUILD_NAME_INVALID:CHARS']);
  return baseError(e, t({ he: 1, en: 0 }) === 1);
}
export const ERR_CODES = Object.keys(ERR);
