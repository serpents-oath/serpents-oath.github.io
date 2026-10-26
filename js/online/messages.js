// BETA ONLINE: what the player reads for each error code of js/online/client.js (and of the server's functions).
// [Hebrew, English]; the Hebrew speaks to the player without a gender (infinitives, plural), as the online UI does.
import { USERNAME } from './names.js';
import { PASSWORD } from './client.js';

const M = {
  NOT_CONFIGURED: ['השרת של המשחק המקוון עוד לא מוגדר בגרסה הזאת.', 'The online service is not set up in this version yet.'],
  NETWORK: ['אין חיבור לשרת. כדאי לבדוק את האינטרנט ולנסות שוב. אם זה נמשך, ייתכן שהשרת במנוחה.', 'Could not reach the server. Check the connection and try again. If it goes on, the server may be asleep.'],
  TIMEOUT: ['השרת לא ענה בזמן. כדאי לנסות שוב בעוד רגע.', 'The server took too long to answer. Try again in a moment.'],
  SERVICE: ['השרת לא זמין כרגע. כדאי לנסות שוב בעוד כמה דקות.', 'The server is not available right now. Try again in a few minutes.'],
  BAD_KEY: ['הגדרות השרת במשחק שגויות (מפתח). צריך לעדכן את המפתחים.', 'The game has the wrong server settings (key). Please tell the developers.'],
  BAD_CREDENTIALS: ['שם המשתמש או הסיסמה לא נכונים.', 'Wrong username or password.'],
  USERNAME_TAKEN: ['שם המשתמש הזה כבר תפוס. אפשר לבחור שם אחר.', 'That username is taken. Choose another one.'],
  'USERNAME_INVALID:EMPTY': ['צריך למלא שם משתמש.', 'Enter a username.'],
  'USERNAME_INVALID:LENGTH': [`שם משתמש: ${USERNAME.min} עד ${USERNAME.max} תווים.`, `Usernames are ${USERNAME.min} to ${USERNAME.max} characters long.`],
  'USERNAME_INVALID:CHARS': ['שם משתמש: רק אותיות (עברית או אנגלית), ספרות וקו תחתון _, בלי רווחים.', 'Usernames use only letters (Hebrew or English), digits and _, with no spaces.'],
  'USERNAME_INVALID:START': ['שם משתמש מתחיל באות.', 'A username starts with a letter.'],
  'USERNAME_INVALID:RESERVED': ['השם הזה שמור. אפשר לבחור שם אחר.', 'That name is reserved. Choose another one.'],
  PASSWORD_EMPTY: ['צריך למלא סיסמה.', 'Enter a password.'],
  PASSWORD_SHORT: [`הסיסמה צריכה להיות באורך ${PASSWORD.min} תווים לפחות.`, `The password needs at least ${PASSWORD.min} characters.`],
  PASSWORD_LONG: ['הסיסמה ארוכה מדי.', 'That password is too long.'],
  PASSWORD_WEAK: ['השרת לא קיבל את הסיסמה הזאת. כדאי לבחור סיסמה ארוכה יותר.', 'The server did not accept that password. Choose a longer one.'],
  PASSWORD_MISMATCH: ['שתי הסיסמאות לא זהות.', 'The two passwords are not the same.'],
  RATE_LIMITED: ['יותר מדי ניסיונות. כדאי לחכות כמה דקות ולנסות שוב.', 'Too many tries. Wait a few minutes and try again.'],
  SESSION_EXPIRED: ['החיבור פג. צריך להיכנס שוב.', 'The session has ended. Please sign in again.'],
  SIGNUP_REJECTED: ['השרת לא קיבל את שם המשתמש הזה. אפשר לנסות שם אחר.', 'The server did not accept that username. Try another one.'],
  SIGNUP_CLOSED: ['ההרשמה סגורה כרגע.', 'Registration is closed right now.'],
  EMAIL_CONFIRM_ON: ['השרת עוד מבקש אישור במייל. צריך לכבות את Confirm email בהגדרות של Supabase.', 'The server still asks for email confirmation. "Confirm email" must be turned off in the Supabase settings.'],
  ACCOUNT_ADDRESS_REJECTED: ['השרת לא קיבל את הכתובת הפנימית של החשבון. צריך לעדכן את המפתחים.', 'The server rejected the account\'s internal address. Please tell the developers.'],
  NO_PROFILE: ['החשבון לא הושלם בשרת. צריך לעדכן את המפתחים.', 'The account is not complete on the server. Please tell the developers.'],
  FORBIDDEN: ['אין הרשאה לפעולה הזאת.', 'That is not allowed.'],
};

export function errorText(e, he) {
  const code = typeof e === 'string' ? e : e?.code || 'UNEXPECTED';
  const m = M[code] || (code.startsWith('USERNAME_INVALID') ? M['USERNAME_INVALID:CHARS'] : null);
  if (m) return m[he ? 0 : 1];
  return he ? `משהו השתבש (${code}). כדאי לנסות שוב.` : `Something went wrong (${code}). Please try again.`;
}
