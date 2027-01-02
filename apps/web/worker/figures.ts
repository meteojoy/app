/** A tudásbázis cikkeinek közös ábrája: két hely óránkénti hőmérséklete vagy szele. */

/** `+1,6°`, `−5,0°` */
export const signed = (value: number, point: string) =>
  `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(1).replace('.', point)}°`;

interface Series {
  name: string;
  values: readonly number[];
}

interface TwoLines {
  label: string;
  high: Series;
  low: Series;
  /** A megjelölt óra; a két név és érték ide kerül, ezért jelmagyarázat nem kell. */
  marked: number;
  /** Az alsó név a pont bal oldalára kerül, ha jobbra a vonalra írna. */
  lowLeft?: boolean;
  /** A függőleges tengely két vége és a vízszintes vonalai. */
  range: readonly [number, number];
  levels: readonly number[];
  /** A függőleges tengely számai után. */
  unit?: string;
  /** Függőleges vonal és felirat helye, óra; üres felirat nem jelenik meg. */
  ticks: readonly (readonly [number, number, string])[];
  number: (value: number) => string;
}

export function twoLines(f: TwoLines): string {
  const [left, right, top, bottom] = [34, 392, 14, 206];
  const [min, max] = f.range;
  const last = f.high.values.length - 1;
  const x = (hour: number) => (left + ((right - left) * hour) / last).toFixed(1);
  const y = (value: number) =>
    Number((top + ((bottom - top) * (max - value)) / (max - min)).toFixed(1));
  const line = (values: readonly number[]) =>
    `M${values.map((v, i) => `${x(i)} ${y(v)}`).join('L')}`;
  const [high, low] = [f.high.values[f.marked]!, f.low.values[f.marked]!];
  const at = x(f.marked);
  const levels = f.levels.map(
    (v) =>
      `<path class="${v ? 'grid' : 'zero'}" d="M${left} ${y(v)}H${right}"/>` +
      `<text x="${left - 5}" y="${y(v) + 4}" text-anchor="end">${String(v).replace('-', '−')}${f.unit ?? '°'}</text>`,
  );
  const ticks = f.ticks.map(
    ([hour, center, text]) =>
      `<path class="grid" d="M${x(hour)} ${top}V${bottom}"/>` +
      (text && `<text x="${x(center)}" y="${bottom + 17}" text-anchor="middle">${text}</text>`),
  );
  return `<svg class="fig" viewBox="0 0 400 230" role="img" aria-label="${f.label}">
${levels.join('')}${ticks.join('')}
<path class="gap" d="M${at} ${y(high) + 5}V${y(low) - 5}"/>
<path class="line low" d="${line(f.low.values)}"/><path class="line high" d="${line(f.high.values)}"/>
<circle class="dot high" cx="${at}" cy="${y(high)}" r="4"/><circle class="dot low" cx="${at}" cy="${y(low)}" r="4"/>
<text class="name" x="${Number(at) - 7}" y="${y(high) - 6}" text-anchor="end">${f.high.name} ${f.number(high)}</text>
<text class="name" x="${Number(at) + (f.lowLeft ? -7 : 2)}" y="${y(low) + 20}"${f.lowLeft ? ' text-anchor="end"' : ''}>${f.low.name} ${f.number(low)}</text>
</svg>`;
}
