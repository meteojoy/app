import { gaugeValue } from './rating-gauge';

describe('gaugeValue', () => {
  it.each([
    ['the start of the scale', -1, 1, 0],
    ['left', -1, 0, 17],
    ['up', 0, -1, 50],
    ['right', 1, 0, 83],
    ['the end of the scale', 1, 1, 100],
  ])('reads %s', (_, dx, dy, value) => {
    expect(gaugeValue(dx, dy, null)).toBe(value);
  });

  it('takes the nearer end in the gap at the bottom', () => {
    expect(gaugeValue(-0.1, 1, null)).toBe(0);
    expect(gaugeValue(0.1, 1, null)).toBe(100);
  });

  it('does not jump across the gap while dragging', () => {
    expect(gaugeValue(-0.1, 1, 98)).toBe(100);
    expect(gaugeValue(0.1, 1, 3)).toBe(0);
  });
});
