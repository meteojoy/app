/**
 * Naptár-feliratkozás (docs/adr/0021): egy hegység napjai egész napos eseményként, iCalendar
 * (RFC 5545) alakban. A naptárprogram időnként újra letölti; az azonosító naponta állandó, így a
 * friss index a régi helyére kerül.
 */
export interface Calendar {
  /** Az azonosítókba; hegységenként és nyelvenként más. */
  id: string;
  name: string;
  url: string;
  /** A közzététel ideje, ISO. */
  updated: string;
  days: { date: string; next: string; title: string; text: string }[];
}

export function calendar({ id, name, url, updated, days }: Calendar): string {
  const stamp = updated.replace(/\.\d+/, '').replace(/[-:]/g, '');
  const date = (day: string) => day.replaceAll('-', '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeteoJoy//Hiking index//EN',
    'METHOD:PUBLISH',
    `NAME:${literal(name)}`,
    `X-WR-CALNAME:${literal(name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    ...days.flatMap((day) => [
      'BEGIN:VEVENT',
      `UID:${day.date}-${id}@meteojoy.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${date(day.date)}`,
      `DTEND;VALUE=DATE:${date(day.next)}`,
      `SUMMARY:${literal(day.title)}`,
      `DESCRIPTION:${literal(day.text)}`,
      `URL:${url}`,
      'TRANSP:TRANSPARENT', // a nap a naptárban szabad marad
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${folded(line)}\r\n`).join('');
}

const literal = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

/** Egy sor legfeljebb 75 bájt; a folytatás szóközzel kezdődik, és betű közepén nem törhet. */
function folded(line: string): string {
  let out = '';
  let bytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > 75) {
      out += '\r\n ';
      bytes = 1;
    }
    out += char;
    bytes += size;
  }
  return out;
}
