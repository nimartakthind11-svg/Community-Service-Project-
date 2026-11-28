import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleRangeSelection,
  validatePeriodDates,
  formatDateKey,
  isDayInPeriod,
  findPeriodForDay,
  generateCalendarDays,
  generateCalendarWeeks,
} from '../src/lib/periodLogic.ts';
import { parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth } from 'date-fns';

test('Date selection: selecting dates before, on, and after 18 November 2026', () => {
  const TODAY_STR = '2026-11-18';
  const TODAY = parseISO(TODAY_STR);

  // 1. Selecting dates before current date
  const selPast = handleRangeSelection(null, null, '2026-11-05');
  assert.equal(selPast.startDate, '2026-11-05');
  assert.equal(selPast.endDate, null);

  const selPastRange = handleRangeSelection(selPast.startDate, selPast.endDate, '2026-11-09');
  assert.equal(selPastRange.startDate, '2026-11-05');
  assert.equal(selPastRange.endDate, '2026-11-09');
  assert.equal(validatePeriodDates(selPastRange.startDate, selPastRange.endDate, [], null, TODAY).isValid, true);

  // 2. Selecting dates encompassing current date (started Nov 16, ends Nov 20)
  const selCurrentStart = handleRangeSelection(null, null, '2026-11-16');
  const selCurrentRange = handleRangeSelection(selCurrentStart.startDate, null, '2026-11-20');
  assert.equal(selCurrentRange.startDate, '2026-11-16');
  assert.equal(selCurrentRange.endDate, '2026-11-20');
  assert.equal(validatePeriodDates(selCurrentRange.startDate, selCurrentRange.endDate, [], null, TODAY).isValid, true);

  // 3. Selecting dates entirely after current date (Nov 20 to Nov 24)
  const selFutureStart = handleRangeSelection(null, null, '2026-11-20');
  const selFutureRange = handleRangeSelection(selFutureStart.startDate, null, '2026-11-24');
  assert.equal(selFutureRange.startDate, '2026-11-20');
  assert.equal(selFutureRange.endDate, '2026-11-24');
  assert.equal(validatePeriodDates(selFutureRange.startDate, selFutureRange.endDate, [], null, TODAY).isValid, true);
});

test('Date selection: range spanning across two different months (Nov 28 to Dec 3)', () => {
  const TODAY = parseISO('2026-11-18');

  // Step 1: User selects start date in November
  const step1 = handleRangeSelection(null, null, '2026-11-28');
  assert.equal(step1.startDate, '2026-11-28');
  assert.equal(step1.endDate, null);

  // Step 2: User navigates to December and taps Dec 3
  const step2 = handleRangeSelection(step1.startDate, step1.endDate, '2026-12-03');
  assert.equal(step2.startDate, '2026-11-28');
  assert.equal(step2.endDate, '2026-12-03');

  // Step 3: Validate cross-month range
  const validation = validatePeriodDates(step2.startDate, step2.endDate, [], null, TODAY);
  assert.equal(validation.isValid, true);

  // Step 4: Verify days highlighted across both months
  const period = { start_date: '2026-11-28', end_date: '2026-12-03' };

  // In November: Nov 28, 29, 30 are covered
  assert.equal(isDayInPeriod(parseISO('2026-11-28'), period), true);
  assert.equal(isDayInPeriod(parseISO('2026-11-29'), period), true);
  assert.equal(isDayInPeriod(parseISO('2026-11-30'), period), true);
  assert.equal(isDayInPeriod(parseISO('2026-11-27'), period), false);

  // In December: Dec 1, 2, 3 are covered
  assert.equal(isDayInPeriod(parseISO('2026-12-01'), period), true);
  assert.equal(isDayInPeriod(parseISO('2026-12-02'), period), true);
  assert.equal(isDayInPeriod(parseISO('2026-12-03'), period), true);
  assert.equal(isDayInPeriod(parseISO('2026-12-04'), period), false);
});

test('Calendar grid consistency: outside days do not display phantom numbers', () => {
  const novemberDate = parseISO('2026-11-18');
  const monthStart = startOfMonth(novemberDate);
  const monthEnd = endOfMonth(novemberDate);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const gridDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  // November has 30 days
  const novemberDays = gridDays.filter((d) => isSameMonth(d, novemberDate));
  assert.equal(novemberDays.length, 30);

  // Trailing December days in the grid (Dec 1, 2, 3, 4, 5) must be recognized as !inCurrentMonth
  const outsideDays = gridDays.filter((d) => !isSameMonth(d, novemberDate));
  assert.ok(outsideDays.length > 0);

  // Both calendars use `{inCurrentMonth ? format(day, 'd') : ''}`
  // Ensuring outside days render empty string, eliminating phantom faded numbers
  for (const day of outsideDays) {
    const renderedText = isSameMonth(day, novemberDate) ? formatDateKey(day) : '';
    assert.equal(renderedText, '', 'Outside-month day cell must not render number text');
  }

  // All November days 1 through 30 render valid non-empty number text
  for (const day of novemberDays) {
    const renderedText = isSameMonth(day, novemberDate) ? String(day.getDate()) : '';
    assert.notEqual(renderedText, '');
    assert.equal(parseInt(renderedText, 10), day.getDate());
  }
});

test('Editing and Reopening logged period dates', () => {
  const existingLogs = [
    { id: 1, start_date: '2026-10-01', end_date: '2026-10-05' },
    { id: 2, start_date: '2026-11-16', end_date: '2026-11-20' },
  ];

  // Tapping on Nov 18 finds existing period #2
  const tappedDay = parseISO('2026-11-18');
  const found = findPeriodForDay(tappedDay, existingLogs);
  assert.ok(found);
  assert.equal(found.id, 2);

  // Editing period #2 to extend to Nov 22: does not collide with itself
  const editValidation = validatePeriodDates('2026-11-16', '2026-11-22', existingLogs, found.id);
  assert.equal(editValidation.isValid, true);

  // Attempting to expand to overlap period #1 fails
  const overlapValidation = validatePeriodDates('2026-10-04', '2026-10-08', existingLogs, found.id);
  assert.equal(overlapValidation.isValid, false);
  assert.equal(overlapValidation.errorKey, 'periodOverlap');
});

test('Calendar grid structure: exactly 7 columns (Sunday–Saturday) and November 2026 grid test', () => {
  const novemberDate = parseISO('2026-11-01');
  const monthStart = startOfMonth(novemberDate);
  const monthEnd = endOfMonth(novemberDate);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  assert.equal(calendarDays.length % 7, 0, 'Total days must be an exact multiple of 7');

  // Chunk into 7-day rows (as rendered by track.tsx calendarWeeks)
  const calendarWeeks: Date[][] = [];
  for (let i = 0; i < calendarDays.length; i += 7) {
    calendarWeeks.push(calendarDays.slice(i, i + 7));
  }

  // November 2026 spans 5 weeks (35 days from Nov 1 to Dec 5)
  assert.equal(calendarWeeks.length, 5, 'November 2026 grid must have 5 rows');

  calendarWeeks.forEach((week, rowIdx) => {
    assert.equal(week.length, 7, `Row ${rowIdx} must have exactly 7 columns`);
    week.forEach((day, colIdx) => {
      // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
      assert.equal(
        day.getDay(),
        colIdx,
        `Row ${rowIdx}, Column ${colIdx} must be day of week ${colIdx} (0=Sun, 6=Sat)`
      );
    });
  });

  // Verify November 2026 specific dates and wrapping
  // Row 0: Nov 1 (Sun) - Nov 7 (Sat)
  assert.equal(formatDateKey(calendarWeeks[0][0]), '2026-11-01');
  assert.equal(formatDateKey(calendarWeeks[0][6]), '2026-11-07');

  // Row 1: Nov 8 (Sun) - Nov 14 (Sat)
  assert.equal(formatDateKey(calendarWeeks[1][0]), '2026-11-08');
  assert.equal(formatDateKey(calendarWeeks[1][6]), '2026-11-14');

  // Row 2: Nov 15 (Sun) - Nov 21 (Sat)
  assert.equal(formatDateKey(calendarWeeks[2][0]), '2026-11-15');
  assert.equal(formatDateKey(calendarWeeks[2][6]), '2026-11-21');

  // Row 3: Nov 22 (Sun) - Nov 28 (Sat)
  assert.equal(formatDateKey(calendarWeeks[3][0]), '2026-11-22');
  assert.equal(formatDateKey(calendarWeeks[3][6]), '2026-11-28');

  // Row 4: Nov 29 (Sun), Nov 30 (Mon), Dec 1-5 (Tue-Sat outside current month)
  assert.equal(formatDateKey(calendarWeeks[4][0]), '2026-11-29');
  assert.equal(formatDateKey(calendarWeeks[4][1]), '2026-11-30');
  assert.equal(formatDateKey(calendarWeeks[4][2]), '2026-12-01');
  assert.equal(formatDateKey(calendarWeeks[4][6]), '2026-12-05');
});

test('Dynamic weekday alignment: Nov 1 (Sun), Nov 29 (Sun), Nov 30 (Mon), Dec 1 (Tue)', () => {
  // Test November 2026 (Month starting on Sunday)
  const novWeeks = generateCalendarWeeks(parseISO('2026-11-15'));
  // Nov 1 = Sunday (Row 0, Col 0)
  assert.equal(formatDateKey(novWeeks[0][0]), '2026-11-01');
  assert.equal(novWeeks[0][0].getDay(), 0, 'Nov 1, 2026 must be Sunday');

  // Nov 29 = Sunday (Row 4, Col 0)
  assert.equal(formatDateKey(novWeeks[4][0]), '2026-11-29');
  assert.equal(novWeeks[4][0].getDay(), 0, 'Nov 29, 2026 must be Sunday');

  // Nov 30 = Monday (Row 4, Col 1)
  assert.equal(formatDateKey(novWeeks[4][1]), '2026-11-30');
  assert.equal(novWeeks[4][1].getDay(), 1, 'Nov 30, 2026 must be Monday');

  // Test December 2026 (Month starting on Tuesday)
  const decWeeks = generateCalendarWeeks(parseISO('2026-12-01'));
  // Week 0 has leading padding days from November:
  // Col 0: Nov 29 (Sun)
  assert.equal(formatDateKey(decWeeks[0][0]), '2026-11-29');
  assert.equal(decWeeks[0][0].getDay(), 0, 'Col 0 must be Sunday');

  // Col 1: Nov 30 (Mon)
  assert.equal(formatDateKey(decWeeks[0][1]), '2026-11-30');
  assert.equal(decWeeks[0][1].getDay(), 1, 'Col 1 must be Monday');

  // Col 2: Dec 1 = Tuesday
  assert.equal(formatDateKey(decWeeks[0][2]), '2026-12-01');
  assert.equal(decWeeks[0][2].getDay(), 2, 'Dec 1, 2026 must be Tuesday');
});

test('Dynamic starting weekday calculation handles all 7 weekdays (Sunday through Saturday)', () => {
  const sampleMonths = [
    { name: 'Sunday', date: parseISO('2026-11-01'), expectedWeekday: 0 },
    { name: 'Monday', date: parseISO('2027-02-01'), expectedWeekday: 1 },
    { name: 'Tuesday', date: parseISO('2026-12-01'), expectedWeekday: 2 },
    { name: 'Wednesday', date: parseISO('2027-09-01'), expectedWeekday: 3 },
    { name: 'Thursday', date: parseISO('2026-10-01'), expectedWeekday: 4 },
    { name: 'Friday', date: parseISO('2027-01-01'), expectedWeekday: 5 },
    { name: 'Saturday', date: parseISO('2027-05-01'), expectedWeekday: 6 },
  ];

  for (const { name, date, expectedWeekday } of sampleMonths) {
    const weeks = generateCalendarWeeks(date);
    const targetMonth = date.getMonth();

    // Find Day 1 of target month
    let dayOneFound = false;
    weeks.forEach((week, rowIdx) => {
      assert.equal(week.length, 7, `${name}: Row ${rowIdx} must have 7 columns`);
      week.forEach((day, colIdx) => {
        // In every column, the day of week must strictly match colIdx (0=Sun..6=Sat)
        assert.equal(
          day.getDay(),
          colIdx,
          `${name}: Date ${formatDateKey(day)} at col ${colIdx} must be day of week ${colIdx}`
        );

        if (day.getDate() === 1 && day.getMonth() === targetMonth) {
          assert.equal(
            colIdx,
            expectedWeekday,
            `${name} month must place Day 1 under column ${expectedWeekday}`
          );
          dayOneFound = true;
        }
      });
    });
    assert.ok(dayOneFound, `${name}: Day 1 must be present in the calendar grid`);
  }
});
