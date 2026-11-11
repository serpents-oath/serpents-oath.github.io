// The Serpent's Oath: Terms of Service and Privacy Policy (Roy 30.10: "accepting terms ... generic terms for our game at
// the legal level"), in Hebrew, English and Spanish. Shown in the launcher (launcher/app/ui/legal.js is a copy made from
// this file by launcher/tools/sync-legal.mjs; launcher/test/account.test.mjs checks they are the same) and in the game's
// "finish your account" step (js/home.js).
//
// !! A TEMPLATE, NOT LEGAL ADVICE. A lawyer should review these texts (for the country the game is run from and the
// !! countries its players are in) before the game is opened to the public. Until then `reviewed` stays false and the
// !! reader shows a small "draft" note.
// !! Roy fills in FILL below (the contact address, the governing law and courts, the operator's name). Every {NAME} in the
// !! texts is replaced by FILL[NAME] when shown.
//
// version: the version a player accepts (stored per account: profiles.terms_version / terms_accepted_at). When the texts
// change in a way players must accept again, raise it here AND in the server's private.legal()
// (server/supabase/migrations/..._account_profile.sql or a later migration): every account is then asked again.
export const LEGAL = {
  version: '2026-10-30',
  minAge: 13,
  reviewed: false,
  FILL: {
    CONTACT_EMAIL: 'serpents-oath@proton.me',
    GOVERNING_LAW: '[GOVERNING LAW AND COURTS: TO BE FILLED IN BY ROY]',
    OPERATOR: "[OPERATOR'S NAME: TO BE FILLED IN BY ROY] (\"The Serpent's Oath\" team)",
  },
  docs: {
    terms: {
      en: {
        title: 'Terms of Service',
        intro: 'These Terms of Service ("Terms") are an agreement between you and {OPERATOR} ("we", "us"), the makers of The Serpent\'s Oath (the "Game"), its launcher and its online services (together, the "Service"). By creating an account or using the Service you agree to these Terms and to our Privacy Policy. If you do not agree, do not use the Service.',
        sections: [
          ['1. Eligibility, minimum age and parental consent', [
            'You must be at least {MIN_AGE} years old to create an account or play online. If you are under the age of legal majority where you live, you may use the Service only with the permission of a parent or legal guardian, who agrees to these Terms on your behalf and is responsible for your use of the Service.',
            'If the law where you live sets a higher minimum age for using online services or for agreeing to the processing of personal data, that higher age applies to you. We may ask for proof of age or of consent, and we may close accounts that do not meet these requirements.',
          ]],
          ['2. Your account and its security', [
            'You agree to give true, current and complete information when you register (including your date of birth) and to keep it up to date. One person may hold an account; accounts are personal and may not be sold, shared, lent or transferred.',
            'You are responsible for keeping your password secret and for everything done with your account. Use a password you do not use anywhere else. If you choose "Remember me", anyone with access to your computer can use your account: do not use it on a shared computer. Tell us at once at {CONTACT_EMAIL} if you think someone else has used your account.',
            'If you sign in with Google or Facebook, your use of that sign-in is also governed by that company\'s own terms.',
          ]],
          ['3. Acceptable conduct and chat', [
            'You agree to play fairly and to treat other players with respect. You must not: harass, threaten, bully, stalk or discriminate against anyone; post hateful, sexual, violent, illegal or otherwise offensive content; share other people\'s personal information; impersonate others, including our staff; spam or advertise; cheat, exploit bugs, use bots, automation or modified clients; interfere with the Service, its servers or other players\' connections; or try to access accounts, data or systems that are not yours.',
            'To keep online play fair, the launcher\'s HERCULES Anti-Cheat checks, before online play starts and from time to time while it runs, whether a known cheat or debugging tool is running on your computer (only the names of known cheat tools are checked). Online play does not start, and may be closed, while such a tool is running. If one is found, only the name of that tool is sent to us, with your account and the time. The offline campaign is not checked.',
            'Chat is for talking about the Game and with other players. Never share passwords or personal details (such as your address, phone number or school) in chat. Chat messages may be checked automatically and reviewed by us to keep the Game safe and to enforce these Terms. Please report bugs and abuse to us instead of using them.',
            'We may remove content, mute, suspend or close accounts that break these rules, at our discretion and, where the law allows, without notice.',
          ]],
          ['4. Virtual items and currency', [
            'The Game contains virtual items, characters, levels and in-game currency (such as drachmas) ("Virtual Items"). Virtual Items have no real-world monetary value, cannot be exchanged for real money or anything of value outside the Game, and are not your property: you receive a limited, personal, revocable licence to use them within the Game.',
            'You may not buy, sell or trade Virtual Items or accounts for real money or outside the Game. We may change, rebalance or remove Virtual Items, and they may be lost when the Service changes, is reset or ends, without compensation unless the law requires otherwise.',
          ]],
          ['5. Beta disclaimer', [
            'The online mode is in beta (test) form. It may contain bugs, may be changed, interrupted, reset or taken offline at any time, and characters, progress and Virtual Items may be wiped or lost, including at the end of the beta. Please do not rely on the online mode for anything important. Your reports help us improve it.',
          ]],
          ['6. Our intellectual property', [
            'The Game, the launcher and all their content (code, art, music, sound, text, characters, names and logos) belong to us or our licensors and are protected by copyright and other laws. We grant you a limited, personal, non-exclusive, non-transferable, revocable licence to install and play the Game for your own non-commercial use, under these Terms.',
            'You may not copy, modify, reverse-engineer, decompile, distribute, sell or make derivative works of the Game or the Service, except as the law expressly allows. Content you post (such as chat messages, character names and bug reports) stays yours, but you give us a worldwide, royalty-free licence to use, store, display and process it to run and improve the Service.',
          ]],
          ['7. Termination', [
            'You may stop using the Service and ask us to delete your account at any time (see the Privacy Policy). We may suspend or close your account, or end your access to the Service, if you break these Terms, if the law requires it, or if we stop offering the Service. When an account is closed, its characters and Virtual Items are lost. Sections 4, 6, 8, 9 and 11 continue to apply after termination.',
          ]],
          ['8. Disclaimer of warranties', [
            'The Service is provided "as is" and "as available", without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose and non-infringement, to the fullest extent the law allows. We do not promise that the Service will be uninterrupted, secure or free of errors, or that your data will never be lost.',
          ]],
          ['9. Limitation of liability', [
            'To the fullest extent the law allows, we will not be liable for any indirect, incidental, special, consequential or punitive damages, or for any loss of data, Virtual Items, profits or goodwill, arising from or related to the Service. Our total liability for any claim related to the Service is limited to the amount you paid us for the Service in the twelve months before the claim (which, for a free game, may be zero).',
            'Nothing in these Terms limits liability that cannot be limited by law, such as liability for death or personal injury caused by negligence, or for fraud, or your rights as a consumer under mandatory law.',
          ]],
          ['10. Changes to these Terms', [
            'We may change these Terms from time to time, for example when the Game or the law changes. We will show the new version in the launcher and the Game. When a change is significant, we will ask you to accept the new version before you continue to play online; if you do not accept it, you may stop using the Service and ask us to delete your account. The version you accepted and when are recorded with your account.',
          ]],
          ['11. Governing law, disputes and contact', [
            'These Terms are governed by {GOVERNING_LAW}, without regard to its conflict-of-laws rules, and disputes will be decided by the courts named there, unless the mandatory law of the country where you live as a consumer gives you the right to bring a claim in your own courts or under your own law.',
            'If any part of these Terms is found unenforceable, the rest stays in effect. Questions about these Terms: {CONTACT_EMAIL}.',
          ]],
        ],
      },
      he: {
        title: 'תנאי השימוש',
        intro: 'תנאי שימוש אלה ("התנאים") הם הסכם בינך לבין {OPERATOR} ("אנחנו"), יוצרי המשחק The Serpent\'s Oath ("המשחק"), המשגר שלו והשירותים המקוונים שלו (יחד: "השירות"). ביצירת חשבון או בשימוש בשירות את/ה מסכים/ה לתנאים אלה ולמדיניות הפרטיות שלנו. אם אינך מסכים/ה, אין להשתמש בשירות.',
        sections: [
          ['1. זכאות, גיל מינימלי והסכמת הורים', [
            'כדי ליצור חשבון או לשחק ברשת יש להיות בן/בת {MIN_AGE} לפחות. מי שטרם הגיע/ה לגיל הבגרות החוקית במקום מגוריו/ה רשאי/ת להשתמש בשירות רק בהסכמת הורה או אפוטרופוס, המסכים/ה לתנאים אלה בשמו/ה ואחראי/ת לשימוש שלו/ה בשירות.',
            'אם החוק במקום מגוריך קובע גיל גבוה יותר לשימוש בשירותים מקוונים או להסכמה לעיבוד מידע אישי, הגיל הגבוה יותר חל עליך. אנחנו רשאים לבקש הוכחת גיל או הסכמה, ולסגור חשבונות שאינם עומדים בדרישות אלה.',
          ]],
          ['2. החשבון שלך ואבטחתו', [
            'את/ה מתחייב/ת למסור בהרשמה מידע נכון, עדכני ומלא (כולל תאריך הלידה) ולעדכן אותו. כל חשבון שייך לאדם אחד; חשבונות הם אישיים ואין למכור, לשתף, להשאיל או להעביר אותם.',
            'האחריות לשמירת הסיסמה בסוד ולכל פעולה שנעשית בחשבון היא שלך. השתמש/י בסיסמה שאינך משתמש/ת בה בשום מקום אחר. בחירה ב"זכור אותי" מאפשרת לכל מי שיש לו גישה למחשב להשתמש בחשבון: אל תבחר/י בה במחשב משותף. אם נראה לך שמישהו אחר השתמש בחשבון, הודע/י לנו מיד בכתובת {CONTACT_EMAIL}.',
            'כניסה באמצעות Google או Facebook כפופה גם לתנאים של אותן חברות.',
          ]],
          ['3. התנהגות ראויה וצ\'אט', [
            'את/ה מתחייב/ת לשחק בהגינות ולכבד את השחקנים האחרים. אסור: להטריד, לאיים, להציק, לעקוב אחרי אדם או להפלות אותו; לפרסם תוכן שנאה, מיני, אלים, בלתי חוקי או פוגעני אחר; לשתף מידע אישי של אחרים; להתחזות לאחרים, כולל לצוות שלנו; לשלוח ספאם או פרסומות; לרמות, לנצל באגים, להשתמש בבוטים, באוטומציה או בתוכנות משחק משונות; להפריע לשירות, לשרתים או לחיבור של שחקנים אחרים; או לנסות לגשת לחשבונות, למידע או למערכות שאינם שלך.',
            'כדי לשמור על משחק אונליין הוגן, HERCULES Anti-Cheat של המשגר בודק, לפני שמשחק האונליין מתחיל ומדי פעם בזמן שהוא פועל, אם פועל במחשב שלך כלי רמאות או דיבאג מוכר (נבדקים רק שמות של כלי רמאות מוכרים). משחק האונליין לא מתחיל, ועשוי להיסגר, כשכלי כזה פועל. אם נמצא כלי כזה, רק שם הכלי נשלח אלינו, יחד עם החשבון והשעה. הקמפיין הלא מקוון אינו נבדק.',
            'הצ\'אט נועד לשיחה על המשחק ועם שחקנים אחרים. לעולם אל תשתף/י בצ\'אט סיסמאות או פרטים אישיים (כמו כתובת, מספר טלפון או בית ספר). הודעות צ\'אט עשויות להיבדק אוטומטית ולהיבחן על ידינו כדי לשמור על בטיחות המשחק ולאכוף תנאים אלה. דווח/י לנו על באגים ועל התנהגות פוגענית במקום לנצל אותם.',
            'אנחנו רשאים להסיר תוכן, להשתיק, להשעות או לסגור חשבונות שמפרים כללים אלה, לפי שיקול דעתנו, ובמידה שהחוק מתיר, ללא הודעה מוקדמת.',
          ]],
          ['4. פריטים ומטבע וירטואליים', [
            'במשחק יש פריטים, דמויות, רמות ומטבע משחק (כמו דרכמות) וירטואליים ("פריטים וירטואליים"). לפריטים וירטואליים אין ערך כספי בעולם האמיתי, אי אפשר להמיר אותם לכסף אמיתי או לכל דבר בעל ערך מחוץ למשחק, והם אינם רכושך: את/ה מקבל/ת רישיון מוגבל, אישי וניתן לביטול להשתמש בהם בתוך המשחק.',
            'אסור לקנות, למכור או לסחור בפריטים וירטואליים או בחשבונות תמורת כסף אמיתי או מחוץ למשחק. אנחנו רשאים לשנות, לאזן מחדש או להסיר פריטים וירטואליים, והם עלולים לאבוד כשהשירות משתנה, מאופס או מסתיים, ללא פיצוי אלא אם החוק מחייב אחרת.',
          ]],
          ['5. הבהרה לגבי גרסת הבטא', [
            'המצב המקוון נמצא בגרסת בטא (ניסיון). הוא עלול להכיל באגים, להשתנות, להיקטע, להתאפס או לרדת מהאוויר בכל עת, ודמויות, התקדמות ופריטים וירטואליים עלולים להימחק או לאבוד, כולל בסוף תקופת הבטא. אין להסתמך על המצב המקוון לשום דבר חשוב. הדיווחים שלך עוזרים לנו לשפר אותו.',
          ]],
          ['6. הקניין הרוחני שלנו', [
            'המשחק, המשגר וכל התוכן שלהם (קוד, גרפיקה, מוזיקה, צלילים, טקסט, דמויות, שמות וסמלים) שייכים לנו או למעניקי הרישיון שלנו ומוגנים בזכויות יוצרים ובדינים אחרים. אנחנו מעניקים לך רישיון מוגבל, אישי, לא בלעדי, שאינו ניתן להעברה וניתן לביטול להתקין את המשחק ולשחק בו לשימושך האישי שאינו מסחרי, בכפוף לתנאים אלה.',
            'אין להעתיק, לשנות, לבצע הנדסה הפוכה, לפרק, להפיץ, למכור או ליצור יצירות נגזרות מהמשחק או מהשירות, אלא במידה שהחוק מתיר במפורש. תוכן שאת/ה מפרסם/ת (כמו הודעות צ\'אט, שמות דמויות ודיווחי באגים) נשאר שלך, אך את/ה מעניק/ה לנו רישיון עולמי ללא תמלוגים להשתמש בו, לשמור, להציג ולעבד אותו לצורך הפעלת השירות ושיפורו.',
          ]],
          ['7. סיום', [
            'את/ה רשאי/ת להפסיק להשתמש בשירות ולבקש למחוק את החשבון בכל עת (ראה/י את מדיניות הפרטיות). אנחנו רשאים להשעות או לסגור את החשבון, או להפסיק את הגישה לשירות, אם הפרת את התנאים, אם החוק מחייב זאת, או אם נפסיק להציע את השירות. עם סגירת חשבון, הדמויות והפריטים הווירטואליים שבו אובדים. סעיפים 4, 6, 8, 9 ו-11 ממשיכים לחול גם לאחר הסיום.',
          ]],
          ['8. העדר אחריות', [
            'השירות ניתן "כמות שהוא" ו"כפי שהוא זמין", ללא אחריות מכל סוג, מפורשת או משתמעת, כולל סחירות, התאמה למטרה מסוימת ואי הפרה, במידה המרבית שהחוק מתיר. איננו מבטיחים שהשירות יפעל ללא הפרעות, בצורה מאובטחת או ללא שגיאות, או שהמידע שלך לעולם לא יאבד.',
          ]],
          ['9. הגבלת אחריות', [
            'במידה המרבית שהחוק מתיר, לא נהיה אחראים לנזקים עקיפים, אגביים, מיוחדים, תוצאתיים או עונשיים, או לאובדן מידע, פריטים וירטואליים, רווחים או מוניטין, הנובעים מהשירות או קשורים אליו. האחריות הכוללת שלנו לכל תביעה הקשורה לשירות מוגבלת לסכום ששילמת לנו עבור השירות בשנים-עשר החודשים שלפני התביעה (במשחק חינמי, ייתכן שהסכום הוא אפס).',
            'דבר בתנאים אלה אינו מגביל אחריות שאי אפשר להגביל על פי חוק, כמו אחריות למוות או לנזק גוף שנגרם ברשלנות, או להונאה, או את זכויותיך כצרכן על פי דין מחייב.',
          ]],
          ['10. שינויים בתנאים', [
            'אנחנו רשאים לשנות תנאים אלה מעת לעת, למשל כשהמשחק או החוק משתנים. הגרסה החדשה תוצג במשגר ובמשחק. כשמדובר בשינוי מהותי, נבקש ממך לאשר את הגרסה החדשה לפני שתמשיך/י לשחק ברשת; אם אינך מאשר/ת אותה, את/ה רשאי/ת להפסיק להשתמש בשירות ולבקש למחוק את החשבון. הגרסה שאישרת ומועד האישור נשמרים בחשבון.',
          ]],
          ['11. הדין החל, סכסוכים ויצירת קשר', [
            'על תנאים אלה חל {GOVERNING_LAW}, בלי להתחשב בכללי ברירת הדין שלו, וסכסוכים יוכרעו בבתי המשפט הנקובים שם, אלא אם הדין המחייב במדינה שבה את/ה גר/ה כצרכן מקנה לך זכות לתבוע בבתי המשפט שלך או לפי הדין שלך.',
            'אם חלק כלשהו מהתנאים יימצא בלתי ניתן לאכיפה, שאר התנאים נשארים בתוקף. שאלות על התנאים: {CONTACT_EMAIL}.',
          ]],
        ],
      },
      es: {
        title: 'Términos del Servicio',
        intro: 'Estos Términos del Servicio (los "Términos") son un acuerdo entre tú y {OPERATOR} ("nosotros"), creadores de The Serpent\'s Oath (el "Juego"), su lanzador y sus servicios en línea (en conjunto, el "Servicio"). Al crear una cuenta o usar el Servicio aceptas estos Términos y nuestra Política de Privacidad. Si no estás de acuerdo, no uses el Servicio.',
        sections: [
          ['1. Requisitos, edad mínima y consentimiento parental', [
            'Debes tener al menos {MIN_AGE} años para crear una cuenta o jugar en línea. Si eres menor de edad según la ley de tu país, solo puedes usar el Servicio con el permiso de tu madre, padre o tutor legal, que acepta estos Términos en tu nombre y es responsable de tu uso del Servicio.',
            'Si la ley de tu país fija una edad mayor para usar servicios en línea o para consentir el tratamiento de datos personales, se aplica esa edad mayor. Podemos pedir prueba de edad o de consentimiento y cerrar las cuentas que no cumplan estos requisitos.',
          ]],
          ['2. Tu cuenta y su seguridad', [
            'Te comprometes a dar información verdadera, actual y completa al registrarte (incluida tu fecha de nacimiento) y a mantenerla al día. Cada cuenta pertenece a una sola persona; las cuentas son personales y no se pueden vender, compartir, prestar ni transferir.',
            'Eres responsable de mantener tu contraseña en secreto y de todo lo que se haga con tu cuenta. Usa una contraseña que no uses en ningún otro sitio. Si eliges "Recordarme", cualquiera con acceso a tu ordenador puede usar tu cuenta: no lo uses en un ordenador compartido. Avísanos de inmediato en {CONTACT_EMAIL} si crees que otra persona ha usado tu cuenta.',
            'Si inicias sesión con Google o Facebook, ese inicio de sesión también se rige por los términos de esa empresa.',
          ]],
          ['3. Conducta aceptable y chat', [
            'Te comprometes a jugar limpio y a tratar con respeto a los demás jugadores. No debes: acosar, amenazar, intimidar, perseguir ni discriminar a nadie; publicar contenido de odio, sexual, violento, ilegal u ofensivo; compartir datos personales de otras personas; suplantar a otros, incluido nuestro equipo; enviar spam o publicidad; hacer trampas, aprovechar errores, usar bots, automatización o clientes modificados; interferir con el Servicio, sus servidores o la conexión de otros jugadores; ni intentar acceder a cuentas, datos o sistemas que no sean tuyos.',
            'Para que el juego online sea justo, HERCULES Anti-Cheat, del lanzador, comprueba antes de que empiece el juego online y de vez en cuando mientras dura si en tu ordenador se está ejecutando una herramienta de trampas o de depuración conocida (solo se comprueban los nombres de herramientas de trampas conocidas). El juego online no empieza, y puede cerrarse, mientras una de ellas esté abierta. Si se encuentra una, solo se nos envía el nombre de esa herramienta, con tu cuenta y la hora. La campaña sin conexión no se comprueba.',
            'El chat sirve para hablar del Juego y con otros jugadores. Nunca compartas en el chat contraseñas ni datos personales (como tu dirección, teléfono o escuela). Los mensajes del chat pueden revisarse de forma automática y por nosotros para mantener el Juego seguro y hacer cumplir estos Términos. Infórmanos de errores y abusos en lugar de aprovecharlos.',
            'Podemos retirar contenido, silenciar, suspender o cerrar cuentas que incumplan estas normas, a nuestro criterio y, cuando la ley lo permita, sin previo aviso.',
          ]],
          ['4. Objetos y moneda virtuales', [
            'El Juego contiene objetos, personajes, niveles y moneda del juego (como dracmas) virtuales ("Objetos Virtuales"). Los Objetos Virtuales no tienen valor monetario real, no se pueden cambiar por dinero real ni por nada de valor fuera del Juego y no son de tu propiedad: recibes una licencia limitada, personal y revocable para usarlos dentro del Juego.',
            'No puedes comprar, vender ni intercambiar Objetos Virtuales o cuentas por dinero real o fuera del Juego. Podemos cambiar, reequilibrar o retirar Objetos Virtuales, que pueden perderse cuando el Servicio cambie, se reinicie o termine, sin compensación salvo que la ley exija otra cosa.',
          ]],
          ['5. Aviso sobre la beta', [
            'El modo en línea está en fase beta (de prueba). Puede contener errores y puede cambiar, interrumpirse, reiniciarse o desconectarse en cualquier momento, y los personajes, el progreso y los Objetos Virtuales pueden borrarse o perderse, también al terminar la beta. No dependas del modo en línea para nada importante. Tus informes nos ayudan a mejorarlo.',
          ]],
          ['6. Nuestra propiedad intelectual', [
            'El Juego, el lanzador y todo su contenido (código, arte, música, sonido, textos, personajes, nombres y logotipos) nos pertenecen a nosotros o a nuestros licenciantes y están protegidos por derechos de autor y otras leyes. Te concedemos una licencia limitada, personal, no exclusiva, intransferible y revocable para instalar y jugar al Juego para tu uso personal no comercial, según estos Términos.',
            'No puedes copiar, modificar, aplicar ingeniería inversa, descompilar, distribuir, vender ni crear obras derivadas del Juego o del Servicio, salvo lo que la ley permita expresamente. El contenido que publiques (como mensajes de chat, nombres de personajes e informes de errores) sigue siendo tuyo, pero nos concedes una licencia mundial y gratuita para usarlo, almacenarlo, mostrarlo y tratarlo para prestar y mejorar el Servicio.',
          ]],
          ['7. Terminación', [
            'Puedes dejar de usar el Servicio y pedirnos que eliminemos tu cuenta en cualquier momento (consulta la Política de Privacidad). Podemos suspender o cerrar tu cuenta, o terminar tu acceso al Servicio, si incumples estos Términos, si la ley lo exige o si dejamos de ofrecer el Servicio. Al cerrarse una cuenta, sus personajes y Objetos Virtuales se pierden. Las secciones 4, 6, 8, 9 y 11 siguen aplicándose tras la terminación.',
          ]],
          ['8. Exención de garantías', [
            'El Servicio se ofrece "tal cual" y "según disponibilidad", sin garantías de ningún tipo, expresas o implícitas, incluidas las de comerciabilidad, idoneidad para un fin concreto y no infracción, en la medida máxima que permita la ley. No prometemos que el Servicio funcione sin interrupciones, de forma segura o sin errores, ni que tus datos nunca se pierdan.',
          ]],
          ['9. Limitación de responsabilidad', [
            'En la medida máxima que permita la ley, no seremos responsables de daños indirectos, incidentales, especiales, consecuentes o punitivos, ni de la pérdida de datos, Objetos Virtuales, beneficios o reputación, derivados del Servicio o relacionados con él. Nuestra responsabilidad total por cualquier reclamación relacionada con el Servicio se limita a lo que nos hayas pagado por el Servicio en los doce meses anteriores a la reclamación (en un juego gratuito, puede ser cero).',
            'Nada de estos Términos limita la responsabilidad que la ley no permite limitar, como la responsabilidad por muerte o lesiones causadas por negligencia o por fraude, ni tus derechos como consumidor según la ley imperativa.',
          ]],
          ['10. Cambios en estos Términos', [
            'Podemos cambiar estos Términos de vez en cuando, por ejemplo cuando cambien el Juego o la ley. Mostraremos la nueva versión en el lanzador y en el Juego. Si el cambio es importante, te pediremos que aceptes la nueva versión antes de seguir jugando en línea; si no la aceptas, puedes dejar de usar el Servicio y pedirnos que eliminemos tu cuenta. La versión que aceptaste y cuándo quedan registradas en tu cuenta.',
          ]],
          ['11. Ley aplicable, disputas y contacto', [
            'Estos Términos se rigen por {GOVERNING_LAW}, sin tener en cuenta sus normas de conflicto de leyes, y las disputas se resolverán ante los tribunales allí indicados, salvo que la ley imperativa del país donde vives como consumidor te dé derecho a reclamar ante tus propios tribunales o según tu propia ley.',
            'Si alguna parte de estos Términos no fuera aplicable, el resto sigue en vigor. Preguntas sobre estos Términos: {CONTACT_EMAIL}.',
          ]],
        ],
      },
    },
    privacy: {
      en: {
        title: 'Privacy Policy',
        intro: 'This Privacy Policy explains what personal data {OPERATOR} ("we") collects when you use The Serpent\'s Oath, its launcher and its online services (the "Service"), why, how long we keep it, and your rights. We collect only what we need to run the Game.',
        sections: [
          ['1. Data we collect', [
            'Account data: your username, email address, password (stored only as a one-way hash by our authentication provider; we never see it), date of birth, gender, the version of the Terms and of this Policy you accepted and when, and, if you sign in with Google or Facebook, the account identifier, name, email address and profile picture link that the provider shares with us.',
            'Gameplay data: your characters (names, appearance, level, experience, items, currency, skills, position and progress in the world), parties, guilds, friends, trades, play time and similar game records.',
            'Chat data: the messages you send in public, party, guild and private chat, with the time and the character that sent them.',
            'Technical data: the IP address and basic device and connection data that our servers and our hosting provider receive with every request, the launcher and game version, and the bug reports you choose to send (which include the text you write and basic details about the Game\'s state).',
            'Anti-cheat data: if the launcher\'s HERCULES Anti-Cheat finds a known cheat or debugging tool running while you start or play online, the name of that tool from our list (not a list of your programs, your files or your windows), how it was recognised, the time, and the launcher and HERCULES versions. The check itself runs on your computer; nothing else about your computer is sent.',
            'On your computer: the launcher stores the game files, your settings and, if you choose "Remember me", a sign-in token protected by your operating system\'s secure storage. You can remove it at any time with "Log out".',
          ]],
          ['2. How we use your data', [
            'To create and run your account and let you sign in; to check your age and that you accepted the Terms; to save and load your characters and progress; to run multiplayer features such as chat, parties, guilds and trades; to keep the Game fair and safe (preventing cheating, abuse and fraud, and enforcing the Terms); to fix bugs and improve the Game; and to send you messages about your account (for example a password reset or an email confirmation). We do not sell your personal data and we do not use it for advertising.',
            'The legal bases for this processing (where the law asks for one) are: performing our agreement with you (the Terms), our legitimate interest in running a safe and working game, your consent where we ask for it, and compliance with legal obligations.',
          ]],
          ['3. Chat translation by a third party', [
            'If you turn on chat translation, the chat messages that are translated for you, or that you send while it is on, are sent to a third-party translation service (such as MyMemory, Google Cloud Translation or DeepL) to be translated, together with the languages involved. Only the text of the message is sent, not your account details. The translation service processes the text under its own terms and privacy policy. If you do not want your messages processed this way, leave translation off.',
          ]],
          ['4. Who else processes your data', [
            'We use service providers who process data on our behalf: our database and authentication provider (Supabase) and its hosting partners; the translation service described above, only when translation is on; Google or Facebook, only if you choose to sign in with them; GitHub, which hosts the Game\'s downloads and website; and an email provider to send account emails. Some of them may process data outside your country, with the safeguards the law requires. We may also disclose data when the law requires it, or to protect the safety of players or the Service.',
          ]],
          ['5. Retention', [
            'We keep your account and gameplay data for as long as your account exists. Chat messages are kept only as long as needed to show them and to look into reports of abuse, and in any case for no longer than 12 months. Bug reports are kept until they are handled and for up to 24 months. Security records (such as failed sign-in attempts) are kept for a short time, usually no more than 30 days. When an account is deleted, its personal data is deleted or anonymised within 30 days, except where the law requires us to keep something longer. Data from the online beta may be deleted when the beta ends.',
          ]],
          ['6. Children', [
            'The Service is not meant for children under {MIN_AGE}, and we do not knowingly collect their personal data. If a parent or guardian believes that a child under {MIN_AGE} has created an account, please contact us at {CONTACT_EMAIL} and we will delete it. Players under the age of legal majority must have a parent\'s or guardian\'s permission to use the Service.',
          ]],
          ['7. Your rights', [
            'Depending on the law where you live (for example the EU and UK GDPR, the Israeli Privacy Protection Law or the US state privacy laws), you may have the right to: access the personal data we hold about you; correct it; delete it ("the right to be forgotten"); receive a copy in a portable format; object to or restrict some processing; withdraw consent at any time; and complain to your data protection authority. To use these rights, write to us at {CONTACT_EMAIL} from the email address of your account. We may need to confirm your identity first, and we will answer within the time the law sets.',
          ]],
          ['8. Security', [
            'We protect your data with reasonable measures: encrypted connections (HTTPS), passwords stored only as hashes, access to each player\'s data limited to that player by the database itself, and the launcher\'s sign-in token kept in your operating system\'s secure storage. No system is perfectly secure, so please use a strong, unique password and keep your computer safe.',
          ]],
          ['9. Changes to this Policy', [
            'We may update this Policy. We will show the new version in the launcher and the Game, and when a change is significant we will ask you to accept it before you continue to play online. The version you accepted and when are recorded with your account.',
          ]],
          ['10. Contact', [
            'Questions, requests and complaints about privacy: {CONTACT_EMAIL}. Controller of your personal data: {OPERATOR}.',
          ]],
        ],
      },
      he: {
        title: 'מדיניות הפרטיות',
        intro: 'מדיניות פרטיות זו מסבירה איזה מידע אישי {OPERATOR} ("אנחנו") אוספים כשאת/ה משתמש/ת במשחק The Serpent\'s Oath, במשגר שלו ובשירותים המקוונים שלו ("השירות"), לשם מה, כמה זמן אנחנו שומרים אותו, ומהן זכויותיך. אנחנו אוספים רק את מה שנחוץ להפעלת המשחק.',
        sections: [
          ['1. המידע שאנחנו אוספים', [
            'פרטי חשבון: שם המשתמש, כתובת האימייל, הסיסמה (נשמרת רק כגיבוב חד-כיווני אצל ספק האימות שלנו; אנחנו לעולם לא רואים אותה), תאריך הלידה, המגדר, גרסת התנאים ומדיניות זו שאישרת ומועד האישור, ואם נכנסת עם Google או Facebook: מזהה החשבון, השם, כתובת האימייל וקישור לתמונת הפרופיל שהספק משתף איתנו.',
            'מידע משחק: הדמויות שלך (שמות, מראה, רמה, ניסיון, פריטים, מטבע, כישורים, מיקום והתקדמות בעולם), קבוצות, גילדות, חברים, החלפות, זמן משחק ורשומות משחק דומות.',
            'מידע צ\'אט: ההודעות שאת/ה שולח/ת בצ\'אט הכללי, הקבוצתי, של הגילדה ובהודעות פרטיות, עם השעה והדמות ששלחה אותן.',
            'מידע טכני: כתובת ה-IP ופרטי מכשיר וחיבור בסיסיים שהשרתים שלנו וספק האירוח שלנו מקבלים בכל בקשה, גרסת המשגר והמשחק, ודיווחי הבאגים שבחרת לשלוח (הכוללים את הטקסט שכתבת ופרטים בסיסיים על מצב המשחק).',
            'מידע של מערכת נגד רמאות: אם HERCULES Anti-Cheat של המשגר מוצא כלי רמאות או דיבאג מוכר שפועל כשמתחילים או משחקים אונליין, שם הכלי מתוך הרשימה שלנו (לא רשימה של התוכנות, הקבצים או החלונות שלך), איך הוא זוהה, השעה, וגרסאות המשגר ו-HERCULES. הבדיקה עצמה רצה במחשב שלך; שום מידע אחר על המחשב לא נשלח.',
            'במחשב שלך: המשגר שומר את קבצי המשחק, את ההגדרות שלך, ואם בחרת "זכור אותי", אסימון כניסה המוגן באחסון המאובטח של מערכת ההפעלה. אפשר למחוק אותו בכל עת עם "התנתקות".',
          ]],
          ['2. איך אנחנו משתמשים במידע', [
            'כדי ליצור ולהפעיל את החשבון ולאפשר כניסה; לבדוק את גילך ושאישרת את התנאים; לשמור ולטעון את הדמויות וההתקדמות; להפעיל את התכונות המרובות-משתתפים כמו צ\'אט, קבוצות, גילדות והחלפות; לשמור על משחק הוגן ובטוח (מניעת רמאות, פגיעה והונאה ואכיפת התנאים); לתקן באגים ולשפר את המשחק; ולשלוח לך הודעות על החשבון (למשל איפוס סיסמה או אימות אימייל). איננו מוכרים את המידע האישי שלך ואיננו משתמשים בו לפרסום.',
            'הבסיס החוקי לעיבוד (במקום שהחוק דורש בסיס כזה): ביצוע ההסכם בינינו (התנאים), האינטרס הלגיטימי שלנו בהפעלת משחק בטוח ותקין, הסכמתך כשאנחנו מבקשים אותה, ועמידה בחובות חוקיות.',
          ]],
          ['3. תרגום הצ\'אט על ידי צד שלישי', [
            'אם הפעלת את תרגום הצ\'אט, הודעות הצ\'אט שמתורגמות עבורך, או שאת/ה שולח/ת כשהתרגום פועל, נשלחות לשירות תרגום של צד שלישי (כמו MyMemory,‏ Google Cloud Translation או DeepL) לצורך תרגום, יחד עם השפות הרלוונטיות. נשלח רק טקסט ההודעה, לא פרטי החשבון שלך. שירות התרגום מעבד את הטקסט לפי התנאים ומדיניות הפרטיות שלו. אם אינך רוצה שההודעות שלך יעובדו כך, השאר/י את התרגום כבוי.',
          ]],
          ['4. מי עוד מעבד את המידע', [
            'אנחנו נעזרים בנותני שירות המעבדים מידע בשמנו: ספק מסד הנתונים והאימות שלנו (Supabase) ושותפי האירוח שלו; שירות התרגום שתואר למעלה, רק כשהתרגום פועל; Google או Facebook, רק אם בחרת להיכנס דרכם; GitHub, המארח את ההורדות ואת אתר המשחק; וספק אימייל לשליחת הודעות החשבון. חלקם עשויים לעבד מידע מחוץ למדינתך, עם אמצעי ההגנה שהחוק דורש. אנחנו עשויים גם למסור מידע כשהחוק מחייב זאת, או כדי להגן על בטיחות השחקנים או השירות.',
          ]],
          ['5. משך השמירה', [
            'אנחנו שומרים את פרטי החשבון ומידע המשחק כל עוד החשבון קיים. הודעות צ\'אט נשמרות רק כל עוד הן נחוצות להצגתן ולבירור דיווחים על פגיעה, ובכל מקרה לא יותר מ-12 חודשים. דיווחי באגים נשמרים עד לטיפול בהם ועד 24 חודשים. רשומות אבטחה (כמו ניסיונות כניסה שנכשלו) נשמרות לזמן קצר, בדרך כלל לא יותר מ-30 יום. כשחשבון נמחק, המידע האישי שבו נמחק או הופך לאנונימי בתוך 30 יום, אלא אם החוק מחייב לשמור משהו זמן רב יותר. מידע מגרסת הבטא המקוונת עשוי להימחק בסיום הבטא.',
          ]],
          ['6. ילדים', [
            'השירות אינו מיועד לילדים מתחת לגיל {MIN_AGE}, ואיננו אוספים ביודעין את המידע האישי שלהם. הורה או אפוטרופוס שסבור/ה שילד מתחת לגיל {MIN_AGE} יצר חשבון מתבקש/ת לפנות אלינו בכתובת {CONTACT_EMAIL} ונמחק אותו. שחקנים שטרם הגיעו לגיל הבגרות החוקית צריכים רשות של הורה או אפוטרופוס כדי להשתמש בשירות.',
          ]],
          ['7. הזכויות שלך', [
            'בהתאם לחוק במקום מגוריך (למשל חוק הגנת הפרטיות הישראלי, ה-GDPR של האיחוד האירופי ובריטניה או חוקי הפרטיות של מדינות ארה"ב), ייתכן שעומדות לך הזכויות: לעיין במידע האישי שאנחנו מחזיקים עליך; לתקן אותו; למחוק אותו ("הזכות להישכח"); לקבל עותק בפורמט נייד; להתנגד לעיבוד מסוים או להגביל אותו; לחזור בך מהסכמה בכל עת; ולהגיש תלונה לרשות להגנת הפרטיות. כדי לממש זכויות אלה כתוב/כתבי לנו בכתובת {CONTACT_EMAIL} מכתובת האימייל של החשבון. ייתכן שנצטרך לאמת את זהותך תחילה, ונשיב בתוך הזמן שהחוק קובע.',
          ]],
          ['8. אבטחה', [
            'אנחנו מגינים על המידע באמצעים סבירים: חיבורים מוצפנים (HTTPS), סיסמאות הנשמרות רק כגיבוב, גישה למידע של כל שחקן המוגבלת לאותו שחקן על ידי מסד הנתונים עצמו, ואסימון הכניסה של המשגר הנשמר באחסון המאובטח של מערכת ההפעלה. אין מערכת מאובטחת לחלוטין, ולכן השתמש/י בסיסמה חזקה וייחודית ושמור/שמרי על המחשב.',
          ]],
          ['9. שינויים במדיניות', [
            'אנחנו עשויים לעדכן מדיניות זו. הגרסה החדשה תוצג במשגר ובמשחק, וכשמדובר בשינוי מהותי נבקש ממך לאשר אותה לפני שתמשיך/י לשחק ברשת. הגרסה שאישרת ומועד האישור נשמרים בחשבון.',
          ]],
          ['10. יצירת קשר', [
            'שאלות, בקשות ותלונות בנושא פרטיות: {CONTACT_EMAIL}. בעל השליטה במידע האישי שלך: {OPERATOR}.',
          ]],
        ],
      },
      es: {
        title: 'Política de Privacidad',
        intro: 'Esta Política de Privacidad explica qué datos personales recoge {OPERATOR} ("nosotros") cuando usas The Serpent\'s Oath, su lanzador y sus servicios en línea (el "Servicio"), para qué, cuánto tiempo los conservamos y cuáles son tus derechos. Solo recogemos lo necesario para que el Juego funcione.',
        sections: [
          ['1. Datos que recogemos', [
            'Datos de la cuenta: tu nombre de usuario, correo electrónico, contraseña (guardada solo como hash irreversible por nuestro proveedor de autenticación; nunca la vemos), fecha de nacimiento, género, la versión de los Términos y de esta Política que aceptaste y cuándo y, si inicias sesión con Google o Facebook, el identificador de la cuenta, el nombre, el correo y el enlace a la foto de perfil que el proveedor comparte con nosotros.',
            'Datos de juego: tus personajes (nombres, aspecto, nivel, experiencia, objetos, moneda, habilidades, posición y progreso en el mundo), grupos, gremios, amigos, intercambios, tiempo de juego y registros similares.',
            'Datos del chat: los mensajes que envías en el chat público, de grupo, de gremio y privado, con la hora y el personaje que los envió.',
            'Datos técnicos: la dirección IP y datos básicos del dispositivo y la conexión que nuestros servidores y nuestro proveedor de alojamiento reciben con cada solicitud, la versión del lanzador y del juego, y los informes de errores que decidas enviar (con el texto que escribas y datos básicos del estado del Juego).',
            'Datos antitrampas: si HERCULES Anti-Cheat, del lanzador, encuentra una herramienta de trampas o de depuración conocida abierta cuando inicias o juegas online, el nombre de esa herramienta según nuestra lista (no una lista de tus programas, archivos o ventanas), cómo se reconoció, la hora y las versiones del lanzador y de HERCULES. La comprobación se hace en tu ordenador; no se envía nada más sobre tu ordenador.',
            'En tu ordenador: el lanzador guarda los archivos del juego, tus ajustes y, si eliges "Recordarme", un token de inicio de sesión protegido por el almacenamiento seguro de tu sistema operativo. Puedes borrarlo cuando quieras con "Cerrar sesión".',
          ]],
          ['2. Cómo usamos tus datos', [
            'Para crear y gestionar tu cuenta y permitirte iniciar sesión; comprobar tu edad y que aceptaste los Términos; guardar y cargar tus personajes y tu progreso; ofrecer las funciones multijugador como el chat, los grupos, los gremios y los intercambios; mantener el Juego justo y seguro (evitar trampas, abusos y fraudes, y hacer cumplir los Términos); corregir errores y mejorar el Juego; y enviarte mensajes sobre tu cuenta (por ejemplo, para restablecer la contraseña o confirmar el correo). No vendemos tus datos personales ni los usamos para publicidad.',
            'Las bases legales de este tratamiento (cuando la ley exige una) son: la ejecución de nuestro acuerdo contigo (los Términos), nuestro interés legítimo en ofrecer un juego seguro y que funcione, tu consentimiento cuando te lo pedimos y el cumplimiento de obligaciones legales.',
          ]],
          ['3. Traducción del chat por un tercero', [
            'Si activas la traducción del chat, los mensajes que se traducen para ti, o que envías mientras está activada, se envían a un servicio de traducción de terceros (como MyMemory, Google Cloud Translation o DeepL) para traducirlos, junto con los idiomas implicados. Solo se envía el texto del mensaje, no los datos de tu cuenta. El servicio de traducción trata el texto según sus propios términos y política de privacidad. Si no quieres que tus mensajes se traten así, deja la traducción desactivada.',
          ]],
          ['4. Quién más trata tus datos', [
            'Usamos proveedores que tratan datos por cuenta nuestra: nuestro proveedor de base de datos y autenticación (Supabase) y sus socios de alojamiento; el servicio de traducción descrito arriba, solo cuando la traducción está activada; Google o Facebook, solo si eliges iniciar sesión con ellos; GitHub, que aloja las descargas y la web del Juego; y un proveedor de correo para los mensajes de la cuenta. Algunos pueden tratar datos fuera de tu país, con las garantías que exige la ley. También podemos revelar datos cuando la ley lo exija o para proteger la seguridad de los jugadores o del Servicio.',
          ]],
          ['5. Conservación', [
            'Conservamos los datos de tu cuenta y de juego mientras exista tu cuenta. Los mensajes del chat se conservan solo el tiempo necesario para mostrarlos e investigar denuncias de abuso y, en todo caso, no más de 12 meses. Los informes de errores se conservan hasta que se gestionan y hasta 24 meses. Los registros de seguridad (como los intentos fallidos de inicio de sesión) se conservan poco tiempo, normalmente no más de 30 días. Al eliminar una cuenta, sus datos personales se eliminan o anonimizan en 30 días, salvo que la ley obligue a conservar algo más tiempo. Los datos de la beta en línea pueden eliminarse al terminar la beta.',
          ]],
          ['6. Menores', [
            'El Servicio no está pensado para menores de {MIN_AGE} años y no recogemos a sabiendas sus datos personales. Si una madre, padre o tutor cree que un menor de {MIN_AGE} años ha creado una cuenta, escríbenos a {CONTACT_EMAIL} y la eliminaremos. Los jugadores menores de edad necesitan el permiso de su madre, padre o tutor para usar el Servicio.',
          ]],
          ['7. Tus derechos', [
            'Según la ley de tu país (por ejemplo, el RGPD de la UE y del Reino Unido, la ley israelí de protección de la privacidad o las leyes de privacidad de los estados de EE. UU.), puedes tener derecho a: acceder a los datos personales que tenemos sobre ti; rectificarlos; suprimirlos ("derecho al olvido"); recibir una copia en un formato portable; oponerte a cierto tratamiento o limitarlo; retirar tu consentimiento en cualquier momento; y reclamar ante tu autoridad de protección de datos. Para ejercer estos derechos, escríbenos a {CONTACT_EMAIL} desde el correo de tu cuenta. Puede que primero tengamos que confirmar tu identidad, y responderemos en el plazo que fije la ley.',
          ]],
          ['8. Seguridad', [
            'Protegemos tus datos con medidas razonables: conexiones cifradas (HTTPS), contraseñas guardadas solo como hash, acceso a los datos de cada jugador limitado a ese jugador por la propia base de datos, y el token de inicio de sesión del lanzador guardado en el almacenamiento seguro de tu sistema operativo. Ningún sistema es totalmente seguro: usa una contraseña fuerte y única y protege tu ordenador.',
          ]],
          ['9. Cambios en esta Política', [
            'Podemos actualizar esta Política. Mostraremos la nueva versión en el lanzador y en el Juego y, si el cambio es importante, te pediremos que la aceptes antes de seguir jugando en línea. La versión que aceptaste y cuándo quedan registradas en tu cuenta.',
          ]],
          ['10. Contacto', [
            'Preguntas, solicitudes y reclamaciones sobre privacidad: {CONTACT_EMAIL}. Responsable del tratamiento de tus datos personales: {OPERATOR}.',
          ]],
        ],
      },
    },
  },
};

// the text with every {NAME} filled in (FILL, MIN_AGE)
export const legalFill = (s, L = LEGAL) => String(s).replace(/\{([A-Z_]+)\}/g, (m, k) => (k === 'MIN_AGE' ? String(L.minAge) : L.FILL[k] ?? m));
