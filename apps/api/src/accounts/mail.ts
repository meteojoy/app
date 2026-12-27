/** A belépési kód levele; a nyelv a böngészőé. */
const TEXTS = {
  en: {
    subject: (code: string) => `${code} is your MeteoJoy sign-in code`,
    text: (code: string) =>
      `Your sign-in code is ${code}. It works for 5 minutes.\n\nIf you did not ask for it, ignore this email: nobody can sign in without the code.\n`,
  },
  hu: {
    subject: (code: string) => `${code} – MeteoJoy belépési kód`,
    text: (code: string) =>
      `A belépési kódod: ${code}. 5 percig érvényes.\n\nHa nem te kérted, hagyd figyelmen kívül ezt a levelet: a kód nélkül senki nem tud belépni.\n`,
  },
};

export interface Mailer {
  key: string;
  from: string;
}

/** Küldés a Resend HTTP-API-ján; hibánál kivételt dob, hogy a felület ne várjon hiába a levélre. */
export async function sendCode(
  { key, from }: Mailer,
  to: string,
  code: string,
  lang: 'en' | 'hu',
): Promise<void> {
  const { subject, text } = TEXTS[lang];
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, subject: subject(code), text: text(code) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Email provider answered ${response.status}`);
}
