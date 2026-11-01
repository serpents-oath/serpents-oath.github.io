// BETA ONLINE: what the player reads for each error code of js/online/client.js (and of the server's functions).
// [Hebrew, English, Spanish (online mode only)]; the Hebrew speaks to the player without a gender (infinitives, plural), as the online UI does.
import { USERNAME } from './names.js';
import { PASSWORD } from './client.js';

const M = {
  NOT_CONFIGURED: ['השרת של המשחק המקוון עוד לא מוגדר בגרסה הזאת.', 'The online service is not set up in this version yet.', 'El servicio en línea aún no está configurado en esta versión.'],
  NETWORK: ['אין חיבור לשרת. כדאי לבדוק את האינטרנט ולנסות שוב. אם זה נמשך, ייתכן שהשרת במנוחה.', 'Could not reach the server. Check the connection and try again. If it goes on, the server may be asleep.', 'No se pudo conectar con el servidor. Revisa la conexión y vuelve a intentarlo. Si continúa, puede que el servidor esté dormido.'],
  TIMEOUT: ['השרת לא ענה בזמן. כדאי לנסות שוב בעוד רגע.', 'The server took too long to answer. Try again in a moment.', 'El servidor tardó demasiado en responder. Vuelve a intentarlo en un momento.'],
  SERVICE: ['השרת לא זמין כרגע. כדאי לנסות שוב בעוד כמה דקות.', 'The server is not available right now. Try again in a few minutes.', 'El servidor no está disponible ahora. Vuelve a intentarlo en unos minutos.'],
  BAD_KEY: ['הגדרות השרת במשחק שגויות (מפתח). צריך לעדכן את המפתחים.', 'The game has the wrong server settings (key). Please tell the developers.', 'El juego tiene una configuración de servidor incorrecta (clave). Avisa a los desarrolladores.'],
  BAD_CREDENTIALS: ['שם המשתמש או הסיסמה לא נכונים.', 'Wrong username or password.', 'Usuario o contraseña incorrectos.'],
  USERNAME_TAKEN: ['שם המשתמש הזה כבר תפוס. אפשר לבחור שם אחר.', 'That username is taken. Choose another one.', 'Ese nombre de usuario ya está ocupado. Elige otro.'],
  'USERNAME_INVALID:EMPTY': ['צריך למלא שם משתמש.', 'Enter a username.', 'Escribe un nombre de usuario.'],
  'USERNAME_INVALID:LENGTH': [`שם משתמש: ${USERNAME.min} עד ${USERNAME.max} תווים.`, `Usernames are ${USERNAME.min} to ${USERNAME.max} characters long.`, `Los nombres de usuario tienen de ${USERNAME.min} a ${USERNAME.max} caracteres.`],
  'USERNAME_INVALID:CHARS': ['שם משתמש: רק אותיות (עברית או אנגלית), ספרות וקו תחתון _, בלי רווחים.', 'Usernames use only letters (Hebrew or English), digits and _, with no spaces.', 'Usa solo letras (hebreas o latinas sin tilde), cifras y _, sin espacios.'],
  'USERNAME_INVALID:START': ['שם משתמש מתחיל באות.', 'A username starts with a letter.', 'El nombre de usuario empieza con una letra.'],
  'USERNAME_INVALID:RESERVED': ['השם הזה שמור. אפשר לבחור שם אחר.', 'That name is reserved. Choose another one.', 'Ese nombre está reservado. Elige otro.'],
  // the account's details (20261109160000_account_profile.sql: "finish your account")
  TOO_YOUNG: ['כדי לשחק ברשת צריך להיות בני 13 לפחות.', 'You must be at least 13 to play online.', 'Debes tener al menos 13 años para jugar en línea.'],
  BIRTH_DATE_INVALID: ['צריך לבחור תאריך לידה תקין.', 'Choose a valid date of birth.', 'Elige una fecha de nacimiento válida.'],
  BIRTH_DATE_LOCKED: ['אי אפשר לשנות את תאריך הלידה.', 'The date of birth cannot be changed.', 'La fecha de nacimiento no se puede cambiar.'],
  GENDER_INVALID: ['צריך לבחור אפשרות למגדר.', 'Choose an option for gender.', 'Elige una opción de género.'],
  TERMS_REQUIRED: ['כדי להמשיך צריך לאשר את תנאי השימוש ואת מדיניות הפרטיות.', 'Accept the Terms of Service and the Privacy Policy to continue.', 'Acepta los Términos del Servicio y la Política de Privacidad para continuar.'],
  TERMS_OUTDATED: ['התנאים התעדכנו. צריך לאשר את הגרסה החדשה.', 'The terms were updated. Please accept the new version.', 'Los términos se actualizaron. Acepta la nueva versión.'],
  PROFILE_INCOMPLETE: ['צריך להשלים את פרטי החשבון לפני שמשחקים.', 'Finish your account before you play.', 'Completa tu cuenta antes de jugar.'],
  NO_PROFILE: ['צריך להשלים את פרטי החשבון לפני שמשחקים.', 'Finish your account before you play.', 'Completa tu cuenta antes de jugar.'],
  // the invitation code (20261116120000_invite_codes.sql): no account without one in the beta
  INVITE_REQUIRED: ['צריך קוד הזמנה כדי ליצור חשבון.', 'An invitation code is required to make an account.', 'Hace falta un código de invitación para crear una cuenta.'],
  INVITE_INVALID: ['קוד ההזמנה לא תקין או שכבר נוצל. הקוד בן 8 אותיות וספרות.', 'That invitation code is not valid, or it was already used. A code has 8 letters and digits.', 'Ese código de invitación no es válido o ya se usó. Un código tiene 8 letras y cifras.'],
  PASSWORD_EMPTY: ['צריך למלא סיסמה.', 'Enter a password.', 'Escribe una contraseña.'],
  PASSWORD_SHORT: [`הסיסמה צריכה להיות באורך ${PASSWORD.min} תווים לפחות.`, `The password needs at least ${PASSWORD.min} characters.`, `La contraseña necesita al menos ${PASSWORD.min} caracteres.`],
  PASSWORD_LONG: ['הסיסמה ארוכה מדי.', 'That password is too long.', 'Esa contraseña es demasiado larga.'],
  PASSWORD_WEAK: ['השרת לא קיבל את הסיסמה הזאת. כדאי לבחור סיסמה ארוכה יותר.', 'The server did not accept that password. Choose a longer one.', 'El servidor no aceptó esa contraseña. Elige una más larga.'],
  PASSWORD_MISMATCH: ['שתי הסיסמאות לא זהות.', 'The two passwords are not the same.', 'Las dos contraseñas no coinciden.'],
  RATE_LIMITED: ['יותר מדי ניסיונות. כדאי לחכות כמה דקות ולנסות שוב.', 'Too many tries. Wait a few minutes and try again.', 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.'],
  SESSION_EXPIRED: ['החיבור פג. צריך להיכנס שוב.', 'The session has ended. Please sign in again.', 'La sesión ha terminado. Vuelve a iniciar sesión.'],
  SIGNUP_REJECTED: ['השרת לא קיבל את שם המשתמש או את קוד ההזמנה. כדאי לבדוק את הקוד או לנסות שם אחר.', 'The server did not accept that username or invitation code. Check the code or try another name.', 'El servidor no aceptó ese usuario o código de invitación. Revisa el código o prueba con otro nombre.'],
  SIGNUP_CLOSED: ['ההרשמה סגורה כרגע.', 'Registration is closed right now.', 'El registro está cerrado ahora.'],
  EMAIL_CONFIRM_ON: ['השרת עוד מבקש אישור במייל. צריך לכבות את Confirm email בהגדרות של Supabase.', 'The server still asks for email confirmation. "Confirm email" must be turned off in the Supabase settings.', 'El servidor todavía pide confirmación por correo. Hay que desactivar "Confirm email" en los ajustes de Supabase.'],
  ACCOUNT_ADDRESS_REJECTED: ['השרת לא קיבל את הכתובת הפנימית של החשבון. צריך לעדכן את המפתחים.', 'The server rejected the account\'s internal address. Please tell the developers.', 'El servidor rechazó la dirección interna de la cuenta. Avisa a los desarrolladores.'],
  FORBIDDEN: ['אין הרשאה לפעולה הזאת.', 'That is not allowed.', 'Eso no está permitido.'],
  // Phases C and D: the sanctuary and the creator
  NAME_TAKEN: ['כבר יש דמות בשם הזה. אפשר לבחור שם אחר.', 'A character already has this name. Choose another.', 'Ya hay un personaje con ese nombre. Elige otro.'],
  SLOTS_FULL: ['כל חמשת המקומות תפוסים. צריך למחוק דמות כדי ליצור חדשה.', 'All five places are taken. Delete a character to create a new one.', 'Los cinco lugares están ocupados. Borra un personaje para crear uno nuevo.'],
  APPEARANCE_INVALID: ['השרת לא קיבל את המראה שנבחר. כדאי לנסות שוב.', 'The server did not accept the chosen look. Try again.', 'El servidor no aceptó el aspecto elegido. Vuelve a intentarlo.'],
  CONFIRM_MISMATCH: ['השם שהוקלד לא תואם לשם הדמות.', 'The name you typed does not match the character.', 'El nombre escrito no coincide con el del personaje.'],
  // the anticheat (20261110160000_anticheat_ban_policy.sql): banned until a GM lifts it
  KICKED: ['החשבון הורחק מהעולם המקוון עד להודעה חדשה, לפי החשדות של מערכת האנטי-צ\'יט. ההתקדמות שלך שמורה. אם זו טעות, כדאי לפנות לצוות.', 'This account is banned from the online world until further notice, on the anticheat\'s suspicions. Your progress is saved. If this is a mistake, tell the team.', 'Esta cuenta queda expulsada del mundo en línea hasta nuevo aviso, por las sospechas del sistema antitrampas. Tu progreso está guardado. Si es un error, avisa al equipo.'],
  NOT_FOUND: ['הדמות לא נמצאה. אולי היא נמחקה ממקום אחר.', 'That character was not found. It may have been deleted elsewhere.', 'No se encontró ese personaje. Puede que se haya borrado en otro lugar.'],
  ORDER_INVALID: ['הסדר לא נשמר, כי הרשימה השתנתה. טוענים אותה מחדש.', 'The order was not saved because the list changed. Loading it again.', 'El orden no se guardó porque la lista cambió. Se vuelve a cargar.'],
  NOT_SIGNED_IN: ['צריך להיכנס לחשבון.', 'Please sign in.', 'Inicia sesión.'],
  PORTRAIT_INVALID: ['הדיוקן לא נשמר (תמונה לא תקינה).', 'The portrait was not saved (not a valid picture).', 'El retrato no se guardó (imagen no válida).'],
  PORTRAIT_TOO_LARGE: ['הדיוקן לא נשמר (התמונה גדולה מדי).', 'The portrait was not saved (the picture is too large).', 'El retrato no se guardó (la imagen es demasiado grande).'],
  STALE_REV: ['הדמות הזאת שוחקה בחלון אחר. ההתקדמות מכאן לא נשמרת. כדאי לחזור למקדש ולהיכנס שוב.', 'This character was played in another window. Progress from here is not saved. Go back to the sanctuary and enter again.', 'Este personaje se jugó en otra ventana. El progreso de aquí no se guarda. Vuelve al santuario y entra de nuevo.'],
  // the account bank (20261115120000_bank_lease.sql) and the Companion app's lock on a character
  CHARACTER_IN_COMPANION: ['הדמות הזאת פתוחה כרגע באפליקציית Companion. צריך לסגור אותה שם (או לחכות כמה דקות) ואז להיכנס שוב.', 'This character is open in the Companion app right now. Close it there (or wait a few minutes) and enter again.', 'Este personaje está abierto ahora en la app Companion. Ciérralo allí (o espera unos minutos) y vuelve a entrar.'],
  BANK_FULL: ['הבנק מלא: אין בו מקום פנוי לזה.', 'The bank is full: there is no free slot for that.', 'El banco está lleno: no hay un espacio libre para eso.'],
  BANK_INVALID: ['אי אפשר להעביר את זה לבנק.', 'That cannot be moved to the bank.', 'Eso no se puede mover al banco.'],
  ITEM_BOUND: ['חפצי משימה, מפתחות, דרכמות ובגדי ההתחלה לא נכנסים לבנק.', 'Quest items, keys, drachmas and starting outfits cannot go in the bank.', 'Los objetos de misión, las llaves, las dracmas y la ropa inicial no entran en el banco.'],
  NOT_ENOUGH: ['אין מספיק מזה.', 'There is not enough of that.', 'No hay suficiente de eso.'],
  WORLD_TOO_LARGE: ['השמירה גדולה מדי ולא נשמרה.', 'The save is too large and was not stored.', 'La partida es demasiado grande y no se guardó.'],
};

// lang: 'he' | 'en' | 'es' (true / false: Hebrew / English, as the first callers passed it)
export function errorText(e, lang) {
  const code = typeof e === 'string' ? e : e?.code || 'UNEXPECTED';
  const i = lang === true || lang === 'he' ? 0 : lang === 'es' ? 2 : 1;
  const m = M[code] || (code.startsWith('USERNAME_INVALID') ? M['USERNAME_INVALID:CHARS'] : null);
  if (m) return m[i] ?? m[1];
  return [`משהו השתבש (${code}). כדאי לנסות שוב.`, `Something went wrong (${code}). Please try again.`, `Algo salió mal (${code}). Vuelve a intentarlo.`][i];
}
