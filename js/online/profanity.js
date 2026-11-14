// BETA ONLINE (Roy 31.10): "In the game, limit curse words, asterisks should come out instead."
// Curse words in Hebrew, English and Spanish turn into asterisks, one for each character they took (nothing is blocked):
// in every chat line (all, whispers, the trade window's chat), in the names shown with them, in the speech bubbles and in a
// line's translation. The same steps run three times, so neither an old page nor a raw send gets a word through:
//   1. the speaker's page masks what it sends (chat.js, trade.js),
//   2. the server masks it again before it publishes or keeps anything (private.chat_mask in
//      server/supabase/migrations/20261112120000_chat_filter.sql: chat_send, whisper and tr_publish go through it, so
//      private.chat_recent never holds the raw word),
//   3. every reader's page masks each line it shows (chat.js, trade.js, translate.js).
// The word list is the website forum's starting list (forum-db branch, 20261111120000_forum.sql private.forum_words),
// (with כוסית / כוסיות, Roy 1.11); the server keeps the same list in private.chat_words (tests/chat_filter.mjs
// checks that the two lists and the two maskers agree).
//
// How a text is read (the forum's normalizer, kept per character so each match maps back to the characters it came from):
//   - each character on its own: compatibility forms unfolded (NFKD: fullwidth letters, ligatures), accents, Hebrew points
//     (niqqud, cantillation), the geresh, quote marks, soft hyphens and zero-width characters dropped (ñ stays ñ), A-Z made
//     lower case, the Cyrillic look-alikes made Latin (а е о р с у х к і ѕ), the Hebrew final letters made ordinary
//     (ך ם ן ף ץ), @ -> a, $ -> s, and ! between two Latin letters -> i;
//   - words: runs of letters and digits (a dropped character inside a word keeps it whole); in a word with a Latin letter
//     the digits read as letters (0 o, 1 i, 3 e, 4 a, 5 s, 7 t: "sh1t", while "455" stays a number);
//   - also read as one word: neighbouring words joined by punctuation without a space ("f.u.c.k", "fu-ck", "f*ck"), and
//     runs of single letters ("f u c k");
//   - a listed word ('w') must be a WHOLE word, so "class", "assassin", "Scunthorpe", "shitake" and "computadora" stay;
//     each of its letters may repeat ("fuuuuck"); a Hebrew one may carry up to two of the prefixes ו ה ב ל ש כ ("וזונה");
//     a stem ('s') counts inside any word (the whole word is masked); a phrase ('p') is whole words in a row.

// [word as written, kind]: 'w' a whole word, 's' a stem counted inside a word, 'p' a phrase
export const WORDS = [
  // English
  ['fuck', 's'], ['fuk', 'w'], ['fuks', 'w'], ['fuking', 'w'], ['fukin', 'w'], ['fck', 'w'], ['fcking', 'w'], ['fcuk', 'w'],
  ['fuq', 'w'], ['fvck', 's'], ['phuck', 's'], ['shit', 'w'], ['shits', 'w'], ['shitty', 'w'], ['shithead', 'w'], ['shithole', 'w'],
  ['bullshit', 'w'], ['horseshit', 'w'], ['bitch', 'w'], ['bitches', 'w'], ['bitchy', 'w'], ['biatch', 'w'], ['asshole', 'w'],
  ['assholes', 'w'], ['ass', 'w'], ['arse', 'w'], ['arsehole', 'w'], ['jackass', 'w'], ['dumbass', 'w'], ['cunt', 'w'],
  ['cunts', 'w'], ['dick', 'w'], ['dicks', 'w'], ['dickhead', 'w'], ['cocksucker', 'w'], ['pussy', 'w'], ['pussies', 'w'],
  ['bastard', 'w'], ['bastards', 'w'], ['slut', 'w'], ['sluts', 'w'], ['whore', 'w'], ['whores', 'w'], ['wanker', 'w'],
  ['wankers', 'w'], ['twat', 'w'], ['nigger', 'w'], ['niggers', 'w'], ['nigga', 'w'], ['niggas', 'w'], ['faggot', 'w'],
  ['faggots', 'w'], ['fag', 'w'], ['fags', 'w'], ['retard', 'w'], ['retarded', 'w'], ['dildo', 'w'], ['douchebag', 'w'],
  ['motherfucker', 'w'], ['stfu', 'w'],
  // Spanish
  ['puta', 'w'], ['putas', 'w'], ['puto', 'w'], ['putos', 'w'], ['putada', 'w'], ['hijoputa', 'w'], ['hijueputa', 'w'],
  ['mierda', 'w'], ['mierdas', 'w'], ['cabron', 'w'], ['cabrona', 'w'], ['cabrones', 'w'], ['coño', 'w'], ['gilipollas', 'w'],
  ['gilipolla', 'w'], ['pendejo', 'w'], ['pendeja', 'w'], ['pendejos', 'w'], ['joder', 'w'], ['jodete', 'w'], ['jodido', 'w'],
  ['jodida', 'w'], ['verga', 'w'], ['vergas', 'w'], ['chingar', 'w'], ['chinga', 'w'], ['chingada', 'w'], ['chingado', 'w'],
  ['chingadera', 'w'], ['culero', 'w'], ['culera', 'w'], ['maricon', 'w'], ['maricones', 'w'], ['marica', 'w'], ['follar', 'w'],
  ['malparido', 'w'], ['malparida', 'w'], ['mamon', 'w'], ['mamada', 'w'], ['pajero', 'w'], ['cojones', 'w'], ['culiao', 'w'],
  ['culiado', 'w'], ['conchetumare', 'w'], ['conchatumadre', 'w'],
  // Hebrew (כוס alone is also "a cup": only its phrases and joined forms; כוסית / כוסיות are listed, Roy 1.11)
  ['זונה', 'w'], ['זונות', 'w'], ['בנזונה', 'w'], ['שרמוט', 's'], ['מניאק', 'w'], ['מניאקים', 'w'], ['מניאקית', 'w'],
  ['מזדיין', 'w'], ['מזדיינת', 'w'], ['מזדיינים', 'w'], ['תזדיין', 'w'], ['תזדייני', 'w'], ['תזדיינו', 'w'], ['יזדיין', 'w'],
  ['להזדיין', 'w'], ['כוסית', 'w'], ['כוסיות', 'w'], ['כוסאם', 's'], ['כוסעם', 's'], ['כוסומו', 'w'], ['כוסאומו', 'w'],
  ['חרא', 'w'], ['פאק', 'w'], ['פאקינג', 'w'], ['ביץ', 'w'], ['קוקסינל', 'w'], ['ערבוש', 'w'], ['ערבושים', 'w'], ['כושי', 'w'],
  ['כוס אמא', 'p'], ['כוס אמק', 'p'], ['כוס אמאשך', 'p'], ['כוס עמק', 'p'], ['כוס אמך', 'p'], ['כוס אחותך', 'p'], ['כוס אוחתק', 'p'],
  // more (v1.121126)
  ['fuker', 'w'], ['fukers', 'w'], ['fukkin', 'w'], ['fucc', 'w'], ['wtf', 'w'], ['gtfo', 'w'], ['mofo', 'w'],
  ['shite', 'w'], ['shitting', 'w'], ['shitter', 'w'], ['shitface', 'w'], ['shitbag', 'w'], ['shitload', 'w'],
  ['shitstorm', 'w'], ['shitshow', 'w'], ['dipshit', 'w'], ['batshit', 'w'], ['apeshit', 'w'], ['bitching', 'w'],
  ['bitched', 'w'], ['sonofabitch', 'w'], ['asses', 'w'], ['asswipe', 'w'], ['asshat', 'w'], ['assface', 'w'],
  ['assclown', 'w'], ['fatass', 'w'], ['smartass', 'w'], ['cunty', 'w'], ['dickface', 'w'], ['dickwad', 'w'],
  ['dickweed', 'w'], ['dickheads', 'w'], ['cocksuckers', 'w'], ['prick', 'w'], ['pricks', 'w'], ['bollocks', 'w'],
  ['bellend', 'w'], ['tosser', 'w'], ['tossers', 'w'], ['wank', 'w'], ['wanking', 'w'], ['jizz', 'w'], ['tits', 'w'],
  ['titties', 'w'], ['skank', 'w'], ['skanks', 'w'], ['slutty', 'w'], ['twats', 'w'], ['whoring', 'w'],
  ['dildos', 'w'], ['douche', 'w'], ['douchebags', 'w'], ['cumshot', 'w'], ['cumslut', 'w'], ['spic', 'w'],
  ['spics', 'w'], ['kike', 'w'], ['kikes', 'w'], ['wetback', 'w'], ['wetbacks', 'w'], ['tranny', 'w'],
  ['trannies', 'w'], ['retards', 'w'], ['fagot', 'w'], ['fagots', 'w'], ['faggy', 'w'], ['niggaz', 'w'],
  ['niggah', 'w'], ['nigguh', 'w'], ['kys', 'w'], ['putita', 'w'], ['putitas', 'w'], ['putazo', 'w'],
  ['putisima', 'w'], ['putamadre', 'w'], ['hijaputa', 'w'], ['hdp', 'w'], ['pinche', 'w'], ['carajo', 'w'],
  ['culo', 'w'], ['culos', 'w'], ['mamahuevo', 'w'], ['mamaguevo', 'w'], ['mamaguevos', 'w'], ['malnacido', 'w'],
  ['malnacida', 'w'], ['joto', 'w'], ['jotos', 'w'], ['sudaca', 'w'], ['sudacas', 'w'], ['maricona', 'w'],
  ['mariconazo', 'w'], ['chingados', 'w'], ['chingadas', 'w'], ['chingate', 'w'], ['chingas', 'w'], ['jodidos', 'w'],
  ['jodidas', 'w'], ['follando', 'w'], ['cabronazo', 'w'], ['cabronas', 'w'], ['pendejas', 'w'], ['pendejada', 'w'],
  ['pelotudo', 'w'], ['pelotuda', 'w'], ['pelotudos', 'w'], ['culiaos', 'w'], ['ctm', 'w'], ['csm', 'w'],
  ['conchesumadre', 'w'], ['conchesumare', 'w'], ['בנזונות', 'w'], ['זנזונת', 'w'], ['מזדיינות', 'w'], ['לזיין', 'w'],
  ['מזיין', 'w'], ['זיינתי', 'w'], ['זיינת', 'w'], ['תזיין', 'w'], ['מניאקיות', 'w'], ['מנייק', 'w'], ['כוסמק', 'w'],
  ['כוסומק', 'w'], ['כוסעומו', 'w'], ['פאקר', 'w'], ['מאדרפאקר', 'w'], ['קוקסינלים', 'w'], ['קוקסינלית', 'w'],
  ['כושים', 'w'], ['כושית', 'w'], ['מפגר', 'w'], ['מפגרת', 'w'], ['מפגרים', 'w'], ['מפגרות', 'w'], ['שמוק', 'w'],
  ['שמוקים', 'w'], ['כוס של אמא', 'p'], ['כוס אחתך', 'p'], ['תאכל זין', 'p'], ['אכול זין', 'p'], ['על הזין', 'p'],
  ['יא זין', 'p'], ['תמצוץ לי', 'p'],
];

// ---------------------------------------------------------------- one character
// (the server's private.chat_norm_char does exactly this: keep the two in step)
const DROP_RE = /[̀-֑ͯ-ׇ­​-‍⁠﻿'’‘`"׳״]/g;
const FROM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZАЕОРСУХКІЅаеорсухкіѕךםןףץ@$ВКМНТԁјһΑΒΕΖΗΙΚΜΝΟΡΤΥΧαβεικνορτυχƒøıł€¢';
const TO = 'abcdefghijklmnopqrstuvwxyzaeopcyxkisaeopcyxkisכמנפצasbkmhtdjhabezhikmnoptyxabeikvoptuxfoilec';
const MAP = new Map([...FROM].map((c, i) => [c, [...TO][i]]));
export function normChar(c) {
  if (c === 'ñ' || c === 'Ñ') return 'ñ';
  let x = c.normalize('NFKD').replace(DROP_RE, '');
  if (!x) return '';
  let o = ''; for (const ch of x) o += MAP.get(ch) ?? ch;
  return o;
}
// a whole text normalized (a word as the list keeps it)
export const normText = (s) => [...String(s ?? '')].map(normChar).join('').replace(/ +/g, ' ').trim();
const WORD_RE = /^[a-z0-9ñא-ת]+$/, LATIN_RE = /^[a-z]+$/;
const leet = (w) => (/[a-z]/.test(w) ? w.replace(/[0-9]/g, (d) => 'oi2easgtbg'[d]) : w);
// the readings of a word: a 1 in a Latin word may also be an l
const leets = (w) => (/[a-z]/.test(w) && w.includes('1') ? [leet(w), leet(w.replace(/1/g, 'l'))] : [leet(w)]);
// a listed word's pattern: each run of one letter becomes "that letter, at least that many times"
export function wordRe(w) {
  let out = '', i = 0; const a = [...w];
  while (i < a.length) { let n = 1; while (i + n < a.length && a[i + n] === a[i]) n++; out += a[i] + '{' + n + ',}'; i += n; }
  return out;
}
const HEB = /^[א-ת]/, PRE = '[והבלשכ]{0,2}(?:מה)?';

let compiled = null;
function compile() {
  const lat = [], heb = [], stem = [], phrases = [];
  for (const [raw, k] of WORDS) {
    const w = normText(raw);
    if (k === 's') stem.push(wordRe(w));
    else if (k === 'p') phrases.push(w.split(' ').map((p, i) => new RegExp('^' + (i === 0 && HEB.test(p) ? PRE : '') + wordRe(p) + '$')));
    else (HEB.test(w) ? heb : lat).push(wordRe(w));
  }
  const alt = (L0) => L0.join('|');
  return {
    lat: lat.length ? new RegExp('^(?:' + alt(lat) + ')$') : null,
    heb: heb.length ? new RegExp('^' + PRE + '(?:' + alt(heb) + ')$') : null,
    heb0: heb.length ? new RegExp('^(?:' + alt(heb) + ')$') : null,
    stem: stem.length ? new RegExp('(?:' + alt(stem) + ')') : null,
    phrases,
  };
}
const bad = (s) => { const C = (compiled ||= compile()); return leets(s).some((w) => !!((C.lat && C.lat.test(w)) || (C.heb && C.heb.test(w)) || (C.stem && C.stem.test(w)))); };
// (for runs of short words joined: Hebrew words without prefixes, Latin stems only)
const badLoose = (s) => { const C = (compiled ||= compile()); return leets(s).some((w) => !!((C.lat && C.lat.test(w)) || (C.heb0 && C.heb0.test(w)) || (C.stem && !/[א-ת]/.test(w) && C.stem.test(w)))); };

// ---------------------------------------------------------------- the masker
const MAX_SPAN = 12; // words joined at most (a chunk "f.u.c.k" is 4)
export function maskText(input) {
  const s = String(input ?? '');
  if (!s) return s;
  const ch = [...s], n = ch.length, nx = ch.map(normChar);
  // classes: W a letter or digit, T dropped (inside a word it keeps the word whole), S a space, P anything else
  const cl = nx.map((x) => (x === '' ? 'T' : /^ +$/.test(x) ? 'S' : WORD_RE.test(x) ? 'W' : 'P'));
  for (let i = 0; i < n; i++) if ((nx[i] === '!' || nx[i] === '¡') && i > 0 && i < n - 1 && LATIN_RE.test(nx[i - 1]) && LATIN_RE.test(nx[i + 1])) { nx[i] = 'i'; cl[i] = 'W'; }
  // the words: [start, end] (first and last letter), text, chunk (the run between spaces it is in)
  const toks = []; let chunk = 0;
  for (let i = 0; i < n;) {
    if (cl[i] === 'S') { chunk++; i++; continue; }
    if (cl[i] !== 'W') { i++; continue; }
    let j = i, last = i, text = '';
    while (j < n && (cl[j] === 'W' || cl[j] === 'T')) { if (cl[j] === 'W') { last = j; text += nx[j]; } j++; }
    toks.push({ s: i, e: last, text, chunk });
    i = j;
  }
  if (!toks.length) return s;
  const mark = new Uint8Array(n);
  const hit = (a, b) => { for (let i = toks[a].s; i <= toks[b].e; i++) mark[i] = 1; };
  const join = (a, b) => { let t0 = ''; for (let k = a; k <= b; k++) t0 += toks[k].text; return t0; };
  // each word; words joined inside one chunk; runs of single letters
  for (let a = 0; a < toks.length; a++) {
    if (bad(toks[a].text)) hit(a, a);
    for (let b = a + 1; b < toks.length && b - a < MAX_SPAN && toks[b].chunk === toks[a].chunk; b++) if (bad(join(a, b))) hit(a, b);
    if ([...toks[a].text].length === 1) for (let b = a + 1; b < toks.length && b - a < MAX_SPAN && [...toks[b].text].length === 1; b++) if (bad(join(a, b))) hit(a, b);
    const short = (u) => [...toks[u].text].length <= 2 && !/^[0-9]+$/.test(toks[u].text);
    if (short(a)) for (let b = a + 1; b < toks.length && b - a < 6 && short(b); b++) { const w = join(a, b); if ([...w].length >= 4 && badLoose(w)) hit(a, b); }
  }
  // phrases: whole words in a row
  for (const P of (compiled ||= compile()).phrases) {
    for (let a = 0; a + P.length <= toks.length; a++) if (P.every((re, k) => leets(toks[a + k].text).some((w) => re.test(w)))) hit(a, a + P.length - 1);
  }
  if (!mark.some(Boolean)) return s;
  return ch.map((c, i) => (mark[i] ? '*' : c)).join('');
}
export const hasCurse = (s) => maskText(s) !== String(s ?? '');
