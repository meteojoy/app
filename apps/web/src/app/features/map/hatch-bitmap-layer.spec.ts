import { hatchPattern } from './hatch-bitmap-layer';

/** Egy (x, y) CSS-pixel helye a csíkok ismétlődésében, ahogy a shader számolja. */
const along = (
  x: number,
  y: number,
  p: { period: number; phase: number },
  height: number,
  slant = 1,
) => {
  const value = (x - slant * (height - y) + p.phase) / p.period;
  return value - Math.floor(value);
};

describe('hatchPattern', () => {
  it('stays fixed to the map while it is panned', () => {
    const before = hatchPattern(6.4, [120, -340], 800, 1);
    const after = hatchPattern(6.4, [157, -329], 800, 1); // 37 px jobbra, 11 px lefelé
    expect(along(300, 200, before, 800)).toBeCloseTo(along(337, 211, after, 800), 6);
    // a másik irányba dőlő csíkozás is
    const other = hatchPattern(6.4, [120, -340], 800, 1, -1);
    const moved = hatchPattern(6.4, [157, -329], 800, 1, -1);
    expect(along(300, 200, other, 800, -1)).toBeCloseTo(along(337, 211, moved, 800, -1), 6);
  });

  it('keeps the spacing within a factor of two at any zoom', () => {
    const base = hatchPattern(5, [0, 0], 800, 2);
    expect(base).toMatchObject({ period: 22, infill: 0 });
    const almost = hatchPattern(5.999, [0, 0], 800, 2);
    expect(almost.period).toBeCloseTo(44, 0);
    expect(almost.infill).toBeCloseTo(1, 2); // a köztes csíkok addigra teljes vastagok
    expect(hatchPattern(6, [0, 0], 800, 2).period).toBe(22);
  });
});
