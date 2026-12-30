import { TIMES, defaultTimes, observationWindow } from './observation-window';

describe('TIMES', () => {
  it('lists every half hour on the 24-hour clock', () => {
    expect(TIMES).toHaveLength(48);
    expect([TIMES[0], TIMES[17], TIMES[28], TIMES[47]]).toEqual([
      '00:00',
      '08:30',
      '14:00',
      '23:30',
    ]);
  });
});

describe('observation window', () => {
  const now = new Date('2026-12-27T12:30'); // helyi idő

  it('starts from the usual hiking hours, today only from the hours that have passed', () => {
    expect(defaultTimes('2026-12-26', now)).toEqual({ from: '10:00', to: '14:00' });
    expect(defaultTimes('2026-12-27', now)).toEqual({ from: '08:00', to: '12:00' });
    expect(defaultTimes('2026-12-27', new Date('2026-12-27T02:10'))).toEqual({
      from: '00:00',
      to: '02:00',
    });
  });

  it('turns local times into instants', () => {
    expect(observationWindow('2026-12-26', '10:00', '14:00', now)).toEqual({
      start: new Date(2026, 11, 26, 10).toISOString(),
      end: new Date(2026, 11, 26, 14).toISOString(),
    });
  });

  it('names what is wrong', () => {
    expect(observationWindow('', '10:00', '14:00', now)).toBe('incomplete');
    expect(observationWindow('2026-12-26', '14:00', '10:00', now)).toBe('order');
    expect(observationWindow('2026-12-27', '10:00', '14:00', now)).toBe('future');
  });
});
