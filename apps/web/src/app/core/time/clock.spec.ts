import { TestBed } from '@angular/core/testing';
import { computed } from '@angular/core';
import { Clock } from './clock';

describe('Clock', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 9, 23, 58) }));
  afterEach(() => vi.useRealTimers());

  it('moves what is computed from the time, every minute and over midnight', () => {
    const clock = TestBed.inject(Clock);
    const minute = computed(() => new Date(clock.now()).getMinutes());
    expect([minute(), clock.today()]).toEqual([58, '2026-12-09']);
    vi.advanceTimersByTime(60_000);
    expect([minute(), clock.today()]).toEqual([59, '2026-12-09']);
    vi.advanceTimersByTime(60_000);
    expect([minute(), clock.today()]).toEqual([0, '2026-12-10']);
  });

  it('is right at once when the page comes back from the background', () => {
    const clock = TestBed.inject(Clock);
    vi.setSystemTime(new Date(2026, 11, 10, 8)); // az időzítő közben állt
    document.dispatchEvent(new Event('visibilitychange'));
    expect(clock.today()).toBe('2026-12-10');
  });
});
