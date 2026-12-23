import { describe, expect, it } from 'vitest';
import {
  historyQuery,
  localInput,
  money,
  moveDate,
  transactionTime,
  validAmount,
  weekStart
} from './finance';

describe('ledger display and validation', () => {
  it('shows Ethiopian birr and two decimal places', () => {
    expect(money(-1000.09)).toBe('-ETB 1,000.09');
    expect(money(0)).toBe('ETB 0.00');
    for (const amount of ['1', '2.0', '0.01', ' 37.35 ']) expect(validAmount(amount)).toBe(true);
    for (const amount of ['', '0', '0.001', '-1', '12.', '1e5', '1234567890123']) {
      expect(validAmount(amount)).toBe(false);
    }
  });

  it('navigates by local calendar dates across a year boundary', () => {
    expect(weekStart(new Date(2027, 0, 3, 23, 59))).toBe('2026-12-28');
    expect(weekStart(new Date(2027, 0, 4))).toBe('2027-01-04');
    expect(moveDate('2026-12-28', 7)).toBe('2027-01-04');
    expect(localInput(new Date(2026, 9, 10, 9, 5))).toBe('2026-10-10T09:05');
  });

  it('opens new entries on the same weekday in the selected week', () => {
    const sunday = new Date(2027, 0, 3, 9, 15);
    expect(transactionTime(null, sunday)).toBe('2027-01-03T09:15');
    expect(transactionTime('2026-12-21', sunday)).toBe('2026-12-27T09:15');
    expect(transactionTime('2027-01-04', sunday)).toBe('2027-01-10T09:15');
  });

  it('builds identical whole-day filters for history and exports', () => {
    const params = historyQuery({ start: '2026-03-08', end: '2026-03-08', q: ' a&b ', type: '' });
    expect(params.get('start_date')).toBe(new Date(2026, 2, 8).toISOString());
    expect(params.get('end_date')).toBe(new Date(2026, 2, 8, 23, 59, 59, 999).toISOString());
    expect(params.get('q')).toBe('a&b');
    expect(params.has('type')).toBe(false);
  });
});
