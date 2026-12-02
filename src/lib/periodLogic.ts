/**
 * periodLogic.ts — Pure functions for period date selection, overlap validation,
 * and calendar day state determination.
 *
 * Offline-first, teen-friendly, non-judgmental.
 */

import {
  parseISO,
  isBefore,
  isAfter,
  isSameDay,
  addDays,
  subDays,
  format,
  startOfDay,
  startOfMonth,
  endOfMonth,
  getDaysInMonth,
  getDay,
} from 'date-fns';
export interface PeriodLogLike {
  start_date: string; // ISO-8601 date string, e.g. "2024-09-12"
  end_date?: string | null;
}

export interface PeriodValidationResult {
  isValid: boolean;
  errorKey?: 'endBeforeStart' | 'futureDate' | 'periodOverlap' | 'invalidDate';
}

/**
 * Format a Date to 'yyyy-MM-dd' ISO string
 */
export function formatDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Normalizes start and end dates for a period. If end_date is null/undefined,
 * treats the period as a 1-day period where end = start.
 */
export function getPeriodInterval(log: PeriodLogLike): { start: Date; end: Date } {
  const start = startOfDay(parseISO(log.start_date));
  const end = log.end_date ? startOfDay(parseISO(log.end_date)) : start;
  return { start, end };
}

/**
 * Check if two period date ranges overlap.
 * Intervals [A_start, A_end] and [B_start, B_end] overlap if:
 * A_start <= B_end AND B_start <= A_end.
 */
export function doPeriodsOverlap(
  periodA: PeriodLogLike,
  periodB: PeriodLogLike
): boolean {
  const a = getPeriodInterval(periodA);
  const b = getPeriodInterval(periodB);

  return (
    (isBefore(a.start, b.end) || isSameDay(a.start, b.end)) &&
    (isBefore(b.start, a.end) || isSameDay(b.start, a.end))
  );
}

/**
 * Validates a period date range:
 * 1. Checks that start_date is present and valid.
 * 2. Checks that end_date (if present) is not before start_date.
 * 3. Checks that this period does not overlap with any existing period
 *    (excluding the one being edited, if `editingId` is provided).
 */
export function validatePeriodDates(
  startDateStr: string,
  endDateStr: string | null,
  existingLogs: (PeriodLogLike & { id?: number })[],
  editingId?: number | null,
  _today?: Date
): PeriodValidationResult {
  if (!startDateStr) {
    return { isValid: false, errorKey: 'invalidDate' };
  }

  const start = startOfDay(parseISO(startDateStr));

  if (isNaN(start.getTime())) {
    return { isValid: false, errorKey: 'invalidDate' };
  }

  let end = start;
  if (endDateStr) {
    end = startOfDay(parseISO(endDateStr));
    if (isNaN(end.getTime())) {
      return { isValid: false, errorKey: 'invalidDate' };
    }

    // End date before start date
    if (isBefore(end, start)) {
      return { isValid: false, errorKey: 'endBeforeStart' };
    }
  }

  const candidate: PeriodLogLike = {
    start_date: startDateStr,
    end_date: endDateStr,
  };

  // Check overlap with existing logs
  for (const log of existingLogs) {
    if (editingId && log.id === editingId) {
      continue; // Skip the log being edited
    }

    if (doPeriodsOverlap(candidate, log)) {
      return { isValid: false, errorKey: 'periodOverlap' };
    }
  }

  return { isValid: true };
}

/**
 * Checks if a given day falls within a period log.
 */
export function isDayInPeriod(day: Date, log: PeriodLogLike): boolean {
  const { start, end } = getPeriodInterval(log);
  const d = startOfDay(day);
  return (
    (isAfter(d, start) || isSameDay(d, start)) &&
    (isBefore(d, end) || isSameDay(d, end))
  );
}

/**
 * Finds which period log covers the given day (if any).
 */
export function findPeriodForDay<T extends PeriodLogLike>(
  day: Date,
  logs: T[]
): T | null {
  for (const log of logs) {
    if (isDayInPeriod(day, log)) {
      return log;
    }
  }
  return null;
}

/**
 * Check if a day is in the predicted period window (e.g. nextPeriodDate ± windowDays).
 */
export function isDayInPredictedWindow(
  day: Date,
  predictedNextDate: Date | null,
  windowDays: number = 3
): boolean {
  if (!predictedNextDate) return false;
  const d = startOfDay(day);
  const center = startOfDay(predictedNextDate);
  const windowStart = addDays(center, -windowDays);
  const windowEnd = addDays(center, windowDays);

  return (
    (isAfter(d, windowStart) || isSameDay(d, windowStart)) &&
    (isBefore(d, windowEnd) || isSameDay(d, windowEnd))
  );
}

/**
 * 2-tap range selection state machine:
 * - Tap 1 (no start, or already have start & end): sets new start, clears end.
 * - Tap 2 (start exists, no end):
 *     - If tappedDay >= start: sets end.
 *     - If tappedDay < start: resets start to tappedDay.
 */
export function handleRangeSelection(
  currentStart: string | null,
  currentEnd: string | null,
  tappedDayStr: string
): { startDate: string; endDate: string | null } {
  // If no start, or if a full range was already selected, begin a new selection
  if (!currentStart || (currentStart && currentEnd)) {
    return { startDate: tappedDayStr, endDate: null };
  }

  // We have a start but no end
  const start = parseISO(currentStart);
  const tapped = parseISO(tappedDayStr);

  if (isBefore(tapped, start)) {
    // Tapped earlier date -> reset start date to the earlier date
    return { startDate: tappedDayStr, endDate: null };
  }

  // Tapped on or after start date -> set end date
  return { startDate: currentStart, endDate: tappedDayStr };
}

/**
 * Generates an array of Date objects for a 7-column calendar grid (Sunday–Saturday).
 * - Dynamically calculates the starting weekday for any given month (0=Sun .. 6=Sat).
 * - Inserts leading padding days from the previous month to align Day 1 under its actual weekday.
 * - Generates all days of the current month.
 * - Appends trailing padding days from the next month so the grid always forms complete 7-day rows.
 * - Never hardcodes any month or year.
 */
export function generateCalendarDays(monthDate: Date): Date[] {
  const monthStart = startOfMonth(monthDate);
  const daysInMonth = getDaysInMonth(monthDate);
  const startWeekday = getDay(monthStart); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

  const days: Date[] = [];
  // 1. Leading days from previous month to align day 1 under its starting weekday
  for (let i = startWeekday - 1; i >= 0; i--) {
    days.push(subDays(monthStart, i + 1));
  }
  // 2. Days of the current month
  for (let i = 0; i < daysInMonth; i++) {
    days.push(addDays(monthStart, i));
  }
  // 3. Trailing days from next month to complete 7-column rows
  const remainder = days.length % 7;
  const trailingCount = remainder === 0 ? 0 : 7 - remainder;
  const monthEnd = endOfMonth(monthDate);
  for (let i = 1; i <= trailingCount; i++) {
    days.push(addDays(monthEnd, i));
  }

  return days;
}

/**
 * Groups calendar days into 7-day rows (Sunday through Saturday).
 */
export function generateCalendarWeeks(monthDate: Date): Date[][] {
  const days = generateCalendarDays(monthDate);
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }
  return weeks;
}

export type RemoveDateAction =
  | { action: 'none' }
  | { action: 'delete' }
  | { action: 'update'; startDate: string; endDate: string | null }
  | {
      action: 'split';
      first: { startDate: string; endDate: string | null };
      second: { startDate: string; endDate: string | null };
    };

/**
 * Removes a single calendar date (`targetDateStr`, yyyy-MM-dd) from a logged period.
 * - Single-day period -> deletes the period.
 * - Start or end of a multi-day period -> trims the range by 1 day.
 * - Middle of a multi-day period -> splits into two non-overlapping periods.
 */
export function removeDateFromPeriod(
  log: PeriodLogLike,
  targetDateStr: string
): RemoveDateAction {
  const { start, end } = getPeriodInterval(log);
  const target = startOfDay(parseISO(targetDateStr));

  if (isBefore(target, start) || isAfter(target, end)) {
    return { action: 'none' };
  }

  const startStr = formatDateKey(start);
  const endStr = formatDateKey(end);

  // Single-day period
  if (isSameDay(start, end)) {
    return { action: 'delete' };
  }

  // Removing start day -> shift start forward by 1
  if (isSameDay(target, start)) {
    const nextStartStr = formatDateKey(addDays(start, 1));
    return {
      action: 'update',
      startDate: nextStartStr,
      endDate: nextStartStr === endStr ? null : endStr,
    };
  }

  // Removing end day -> shift end backward by 1
  if (isSameDay(target, end)) {
    const prevEndStr = formatDateKey(subDays(end, 1));
    return {
      action: 'update',
      startDate: startStr,
      endDate: startStr === prevEndStr ? null : prevEndStr,
    };
  }

  // Removing a day strictly in the middle -> split into two periods
  const firstEndStr = formatDateKey(subDays(target, 1));
  const secondStartStr = formatDateKey(addDays(target, 1));

  return {
    action: 'split',
    first: {
      startDate: startStr,
      endDate: startStr === firstEndStr ? null : firstEndStr,
    },
    second: {
      startDate: secondStartStr,
      endDate: secondStartStr === endStr ? null : endStr,
    },
  };
}
