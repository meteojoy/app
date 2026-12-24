import { describe, expect, it } from 'vitest';
import { type Line, drawOrder } from './meteogram';

describe('drawOrder', () => {
  const t2m: Line = { field: 't2m', label: 'T', color: '--t', band: true };
  const dew: Line = { field: 'td2m', label: 'Td', color: '--d' };
  const wind: Line = { field: 'wind10m', label: 'W', color: '--w', band: true };

  it('puts each band before its line and indexes the bands from 1', () => {
    const has = new Set(['t2m', 't2m/low', 't2m/high', 'td2m', 'wind10m', 'wind10m/low']);

    const { drawn, bands } = drawOrder([t2m, dew, wind], (f) => has.has(f));

    // a szélnek csak az alsó széle van meg: sáv nélkül rajzolódik
    expect(drawn.map((d) => d.field)).toEqual(['t2m/low', 't2m/high', 't2m', 'td2m', 'wind10m']);
    expect(bands).toEqual([[2, 1]]);
  });
});
