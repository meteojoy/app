import { colorize } from './raster-fallback';

// 256 elemű színskála: a k. elem színe (k, 255 − k, 0, 255)
const ramp = new Uint8ClampedArray(256 * 4).map((_, i) => [i >> 2, 255 - (i >> 2), 0, 255][i % 4]);
const encoding = { scale: 1, offset: 0, nodata: 255, unit: 'index' };

const gray = (...values: number[]) => new Uint8ClampedArray(values.flatMap((v) => [v, v, v, 255]));

describe('colorize', () => {
  it('maps index values onto the colour ramp', () => {
    const pixels = gray(0, 50, 100);
    colorize(pixels, ramp, encoding);
    expect([...pixels]).toEqual([0, 255, 0, 255, 128, 127, 0, 255, 255, 0, 0, 255]);
  });

  it('makes nodata transparent and clamps values outside the domain', () => {
    const pixels = gray(255, 200);
    colorize(pixels, ramp, encoding);
    expect(pixels[3]).toBe(0);
    expect([...pixels.slice(4)]).toEqual([255, 0, 0, 255]);
  });

  it('applies scale and offset before the domain', () => {
    const pixels = gray(10);
    colorize(pixels, ramp, { ...encoding, scale: 0.5, offset: -5 }, [-5, 5]);
    expect(pixels[0]).toBe(128); // 10 × 0,5 − 5 = 0, a [−5, 5] tartomány közepe → t = 0,5
  });
});
