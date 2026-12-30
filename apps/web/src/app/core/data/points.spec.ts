import type { PointPack, Points } from '@meteojoy/contracts';
import { PointReader, type TileFetcher, locate, readPoint } from './points';

// 5 × 5-ös rács, 2 × 2-es blokkok: egy blokk 3 × 3 cella
const points: Points = {
  grid: { north: 48, west: 18, step: 0.1, rows: 5, cols: 5 },
  block: 2,
  zoom: 1,
  fields: [
    {
      id: 't2m',
      kind: 'variable',
      variable: 't2m',
      type: 'i16',
      scale: 0.01,
      offset: 0,
      nodata: -32768,
      unit: '°C',
      time: 'step',
      interpolation: 'bilinear',
    },
    {
      id: 'hiking/cutoff',
      kind: 'cutoff',
      activity: 'hiking',
      type: 'u8',
      scale: 1,
      offset: 0,
      nodata: 255,
      unit: 'bool',
      time: 'step',
      interpolation: 'nearest',
    },
    {
      id: 'hiking/day_mean',
      kind: 'day_mean',
      activity: 'hiking',
      type: 'i16',
      scale: 0.01,
      offset: 0,
      nodata: -32768,
      unit: 'index',
      time: 'day',
      interpolation: 'bilinear',
    },
  ],
  packs: [],
};
const pack: PointPack = {
  access: 'free',
  path: 'free/runs/2026120900/points.pmtiles',
  steps: ['2026-12-09T00:00:00Z', '2026-12-09T03:00:00Z'],
  days: ['2026-12-09'],
};

/** Egy blokk bájtjai: mezőnként (idő, cella) sorrendben. */
function payload(t2m: number[][], cutoff: number[][], dayMean: number[]): ArrayBuffer {
  const i16 = (values: number[]) => new Uint8Array(Int16Array.from(values).buffer); // little-endian
  return new Uint8Array([...i16(t2m.flat()), ...cutoff.flat(), ...i16(dayMean)]).buffer;
}

const nine = (f: (cell: number) => number) => Array.from({ length: 9 }, (_, c) => f(c));

describe('locate', () => {
  it('finds the block and the bilinear quad of a point', () => {
    const at = locate(points, 47.75, 18.15)!;
    expect([at.x, at.y, at.row, at.col]).toEqual([0, 1, 0, 1]);
    expect(at.dy).toBeCloseTo(0.5);
    expect(at.dx).toBeCloseTo(0.5);
  });

  it('keeps the last row and column inside the grid', () => {
    const at = locate(points, 47.6, 18.4)!;
    expect([at.x, at.y, at.row, at.col]).toEqual([1, 1, 1, 1]);
    expect(at.dy).toBeCloseTo(1);
    expect(at.dx).toBeCloseTo(1);
  });

  it('returns null outside the grid', () => {
    expect(locate(points, 48.05, 18.2)).toBeNull();
    expect(locate(points, 47.8, 17.99)).toBeNull();
  });
});

describe('readPoint', () => {
  const at = { x: 0, y: 0, row: 0, col: 0, dy: 0.25, dx: 0.5 };

  it('interpolates bilinearly and decodes the scale', () => {
    // a bal felső négyes: cellák 0, 1, 3, 4
    const t2m = [nine((c) => c * 100), nine((c) => 1000 + c * 100)];
    const series = readPoint(
      points,
      pack,
      payload(
        t2m,
        [nine(() => 0), nine(() => 0)],
        nine(() => 5000),
      ),
      at,
    );
    // (0·0,375 + 1·0,375 + 3·0,125 + 4·0,125) = 1,25 → 125 raw → 1,25 °C
    expect(series.values.get('t2m')![0]).toBeCloseTo(1.25);
    expect(series.values.get('t2m')![1]).toBeCloseTo(11.25);
    expect(series.values.get('hiking/day_mean')).toEqual([50]);
  });

  it('skips missing corners like the map shader, and gives up below half coverage', () => {
    const t2m = [nine((c) => (c === 0 ? -32768 : 400)), nine((c) => (c === 4 ? 400 : -32768))];
    const series = readPoint(
      points,
      pack,
      payload(
        t2m,
        [nine(() => 0), nine(() => 0)],
        nine(() => 0),
      ),
      at,
    );
    expect(series.values.get('t2m')![0]).toBeCloseTo(4); // 0,625 súly maradt
    expect(series.values.get('t2m')![1]).toBeNull(); // csak 0,125 súly
  });

  it('takes the corner with the largest weight for nearest fields', () => {
    const cutoff = [nine((c) => (c === 1 ? 1 : 0)), nine((c) => (c === 0 ? 255 : 1))];
    const near = { ...at, dx: 0.75 }; // a jobb felső sarok (1. cella) a legközelebbi
    const series = readPoint(
      points,
      pack,
      payload(
        [nine(() => 0), nine(() => 0)],
        cutoff,
        nine(() => 0),
      ),
      near,
    );
    expect(series.values.get('hiking/cutoff')).toEqual([1, 1]);
  });

  it('rejects a block whose size does not match the manifest', () => {
    expect(() => readPoint(points, pack, new ArrayBuffer(10), at)).toThrow(/does not match/);
  });
});

describe('PointReader', () => {
  const t2m = [nine(() => 1200), nine(() => 1300)];
  const cutoff = [nine(() => 0), nine(() => 1)];
  const whole = payload(
    t2m,
    cutoff,
    nine(() => 5000),
  );
  const shared = payload(t2m, [], []);
  const hiking = payload(
    [],
    cutoff,
    nine(() => 5000),
  );
  const expected = { t2m: [12, 13], 'hiking/cutoff': [0, 1], 'hiking/day_mean': [50] };
  const own: PointPack = { ...pack, path: 'free/hiking.pmtiles', activity: 'hiking' };
  const premium: PointPack = { ...pack, path: 'premium/points.pmtiles', access: 'premium' };

  const read = async (packs: PointPack[], files: Record<string, ArrayBuffer>) => {
    const get = vi.fn(async (path: string) => files[path]);
    const reader = new PointReader({ get } as unknown as TileFetcher);
    const series = await reader.at({ ...points, packs }, packs[0]!, 47.95, 18.05);
    return { series, paths: get.mock.calls.map(([path]) => path) };
  };

  it('puts the shared pack and the packs of the activities together', async () => {
    const packs = [pack, own, premium, { ...premium, path: 'premium/x', activity: 'hiking' }];
    const { series, paths } = await read(packs, { [pack.path]: shared, [own.path]: hiking });
    expect(series!.pack).toBe(pack);
    expect(Object.fromEntries(series!.values)).toEqual(expected);
    expect(paths).toEqual([pack.path, own.path]); // a premium csomagok nem kellenek
  });

  it('reads a run from before the split, with every field in one pack', async () => {
    const { series } = await read([pack, premium], { [pack.path]: whole });
    expect(Object.fromEntries(series!.values)).toEqual(expected);
  });

  it('has no series over the sea', async () => {
    expect((await read([pack, own], {})).series).toBeNull();
  });
});
