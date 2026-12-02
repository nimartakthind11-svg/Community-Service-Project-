/**
 * Track Screen — Screen 3 of Sakhi
 *
 * Cycle tracker with:
 *  - Month calendar grid (built with date-fns, no heavy external library)
 *  - Highlight for logged period days, today, and predicted next window
 *  - Next period prediction card
 *  - Average cycle & Next period stat cards
 *  - Logged periods list with quick Edit / Remove actions
 *  - Floating primary button "Log or edit period dates"
 *  - Full Range-selection Bottom Sheet for logging, editing, or removing period dates
 *  - Cross-platform day-tap removal & edit modal (works on Android, iOS, and Web)
 */

import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  Animated,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Calendar as CalendarIcon,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react-native';
import {
  isSameMonth,
  isToday,
  addMonths,
  subMonths,
  format,
  parseISO,
  differenceInCalendarDays,
} from 'date-fns';

import { ScreenWrapper } from '@/components/ScreenWrapper';
import { AppHeader } from '@/components/AppHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Colors, Typography, Spacing, Radii, Shadows, Layout } from '@/constants/theme';
import { usePeriodLogs } from '@/db/hooks/usePeriodLogs';
import { calculateCyclePrediction } from '@/lib/cycle';
import {
  formatDateKey,
  validatePeriodDates,
  handleRangeSelection,
  findPeriodForDay,
  isDayInPeriod,
  isDayInPredictedWindow,
  generateCalendarWeeks,
} from '@/lib/periodLogic';
import { PeriodLog } from '@/db/schema';
import { triggerKeyHaptic, triggerSuccessHaptic, triggerErrorHaptic } from '@/utils/haptics';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function formatLogRange(log: PeriodLog): string {
  const start = parseISO(log.start_date);
  if (!log.end_date || log.end_date === log.start_date) {
    return format(start, 'MMM d, yyyy');
  }
  const end = parseISO(log.end_date);
  if (start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`;
  }
  return `${format(start, 'MMM d, yyyy')} – ${format(end, 'MMM d, yyyy')}`;
}

function getLogDayCount(log: PeriodLog): number {
  if (!log.end_date || log.end_date === log.start_date) return 1;
  return Math.max(1, differenceInCalendarDays(parseISO(log.end_date), parseISO(log.start_date)) + 1);
}

// ────────────────────────────────────────────────────────────────────────────
// Period Log Sheet Component
// ────────────────────────────────────────────────────────────────────────────

interface LogSheetProps {
  visible: boolean;
  onClose: () => void;
  onSave: (startDate: string, endDate: string | null, id?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
  existingLogs: PeriodLog[];
  editingLog?: PeriodLog | null;
  initialSelectedDay?: string | null;
}

const LogPeriodSheet: React.FC<LogSheetProps> = ({
  visible,
  onClose,
  onSave,
  onDelete,
  existingLogs,
  editingLog: initialEditingLog,
  initialSelectedDay,
}) => {
  const { t } = useTranslation();
  const [slideAnim] = useState(() => new Animated.Value(500));

  const [activeEditingLog, setActiveEditingLog] = useState<PeriodLog | null>(
    () => initialEditingLog ?? null
  );
  const [sheetMonth, setSheetMonth] = useState<Date>(() => {
    if (initialEditingLog) return parseISO(initialEditingLog.start_date);
    if (initialSelectedDay) return parseISO(initialSelectedDay);
    return new Date();
  });
  const [selectedStart, setSelectedStart] = useState<string | null>(
    () => initialEditingLog?.start_date ?? initialSelectedDay ?? null
  );
  const [selectedEnd, setSelectedEnd] = useState<string | null>(
    () => initialEditingLog?.end_date ?? null
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [confirmRemoveInline, setConfirmRemoveInline] = useState(false);

  // Entrance animation on mount
  React.useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();
  }, [slideAnim]);

  // Mini calendar weeks for sheetMonth (dynamically aligned to starting weekday)
  const sheetWeeks = useMemo(() => {
    return generateCalendarWeeks(sheetMonth);
  }, [sheetMonth]);

  const selectLogForEditing = (log: PeriodLog) => {
    triggerKeyHaptic();
    setActiveEditingLog(log);
    setSelectedStart(log.start_date);
    setSelectedEnd(log.end_date ?? null);
    setSheetMonth(parseISO(log.start_date));
    setValidationError(null);
    setConfirmRemoveInline(false);
  };

  const handleDayPress = (day: Date) => {
    triggerKeyHaptic();
    setValidationError(null);
    setConfirmRemoveInline(false);

    // If creating new and no start selected yet, tapping a logged day opens it for editing/removal
    if (!activeEditingLog && !selectedStart) {
      const existing = findPeriodForDay(day, existingLogs);
      if (existing) {
        selectLogForEditing(existing);
        return;
      }
    }

    const dayStr = formatDateKey(day);
    const nextSelection = handleRangeSelection(selectedStart, selectedEnd, dayStr);
    setSelectedStart(nextSelection.startDate);
    setSelectedEnd(nextSelection.endDate);
  };

  const handleSave = async () => {
    if (!selectedStart) {
      setValidationError(t('track.sheet.errors.invalidDate'));
      triggerErrorHaptic();
      return;
    }

    const validation = validatePeriodDates(
      selectedStart,
      selectedEnd,
      existingLogs,
      activeEditingLog?.id
    );

    if (!validation.isValid && validation.errorKey) {
      triggerErrorHaptic();
      setValidationError(t(`track.sheet.errors.${validation.errorKey}`));
      return;
    }

    try {
      setIsSubmitting(true);
      await onSave(selectedStart, selectedEnd, activeEditingLog?.id);
      triggerSuccessHaptic();
      setShowSuccessToast(true);
      setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 650);
    } catch {
      setIsSubmitting(false);
      triggerErrorHaptic();
    }
  };

  const handleConfirmDelete = async () => {
    if (!activeEditingLog || !onDelete) return;
    try {
      setIsSubmitting(true);
      await onDelete(activeEditingLog.id);
      triggerSuccessHaptic();
      setIsSubmitting(false);
      onClose();
    } catch {
      setIsSubmitting(false);
      triggerErrorHaptic();
    }
  };

  // Helper to check if a day is within selected start & end
  const isSelected = (day: Date) => {
    if (!selectedStart) return false;
    const dStr = formatDateKey(day);
    if (!selectedEnd) return dStr === selectedStart;
    return dStr >= selectedStart && dStr <= selectedEnd;
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.sheetOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          style={[styles.sheetContent, { transform: [{ translateY: slideAnim }] }]}
        >
          {/* Handle */}
          <View style={styles.sheetHandle} />

          {/* Header */}
          <View style={styles.sheetHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>
                {activeEditingLog ? t('track.sheet.editTitle') : t('track.sheet.title')}
              </Text>
              <Text style={styles.sheetSubtitle}>{t('track.sheet.subtitle')}</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.sheetCloseBtn}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('track.sheet.cancelButton')}
            >
              <X size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Success Banner */}
            {showSuccessToast && (
              <View style={styles.successToast}>
                <CheckCircle2 size={18} color={Colors.success} />
                <Text style={styles.successToastText}>{t('track.sheet.successMessage')}</Text>
              </View>
            )}

            {/* Quick switcher for saved periods when opened from bottom button */}
            {existingLogs.length > 0 && !activeEditingLog && (
              <View style={styles.savedChipsSection}>
                <Text style={styles.savedChipsLabel}>
                  {t('track.sheet.existingLoggedLabel')}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.savedChipsRow}
                >
                  {existingLogs.map((log) => (
                    <Pressable
                      key={log.id}
                      onPress={() => selectLogForEditing(log)}
                      style={({ pressed }) => [
                        styles.savedLogChip,
                        pressed && { opacity: 0.8 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('track.editPeriod')}: ${formatLogRange(log)}`}
                    >
                      <Pencil size={12} color={Colors.primary} />
                      <Text style={styles.savedLogChipText}>{formatLogRange(log)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Range Preview Badge */}
            <View style={styles.rangePreviewBox}>
              <View style={styles.rangePreviewCol}>
                <Text style={styles.rangeLabel}>{t('track.sheet.startDateLabel')}</Text>
                <Text style={styles.rangeValue}>
                  {selectedStart
                    ? format(parseISO(selectedStart), 'MMM d, yyyy')
                    : t('track.sheet.notSelected')}
                </Text>
              </View>
              <View style={styles.rangeDivider} />
              <View style={styles.rangePreviewCol}>
                <Text style={styles.rangeLabel}>{t('track.sheet.endDateLabel')}</Text>
                <Text style={styles.rangeValue}>
                  {selectedEnd
                    ? format(parseISO(selectedEnd), 'MMM d, yyyy')
                    : selectedStart
                    ? format(parseISO(selectedStart), 'MMM d, yyyy')
                    : '—'}
                </Text>
              </View>
            </View>

            {/* Mini Month Navigator */}
            <View style={styles.calendarNavRow}>
              <Pressable
                onPress={() => setSheetMonth((m) => subMonths(m, 1))}
                style={styles.navArrow}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
              >
                <ChevronLeft size={20} color={Colors.primary} />
              </Pressable>
              <Text style={styles.navMonthTitle}>{format(sheetMonth, 'MMMM yyyy')}</Text>
              <Pressable
                onPress={() => setSheetMonth((m) => addMonths(m, 1))}
                style={styles.navArrow}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <ChevronRight size={20} color={Colors.primary} />
              </Pressable>
            </View>

            {/* Weekday Row */}
            <View style={styles.weekdaysRow}>
              {WEEKDAYS.map((w, idx) => (
                <Text key={idx} style={styles.weekdayText}>
                  {w}
                </Text>
              ))}
            </View>

            {/* Days Grid */}
            <View style={styles.daysGrid}>
              {sheetWeeks.map((week, weekIdx) => (
                <View key={weekIdx} style={styles.calendarRow}>
                  {week.map((day, idx) => {
                    const inCurrentMonth = isSameMonth(day, sheetMonth);
                    const selected = inCurrentMonth && isSelected(day);
                    const isStartDay = inCurrentMonth && selectedStart === formatDateKey(day);
                    const isEndDay = inCurrentMonth && selectedEnd === formatDateKey(day);
                    const isOtherLogged =
                      inCurrentMonth &&
                      !selected &&
                      existingLogs.some(
                        (l) => l.id !== activeEditingLog?.id && isDayInPeriod(day, l)
                      );

                    return (
                      <Pressable
                        key={idx}
                        onPress={() => inCurrentMonth && handleDayPress(day)}
                        disabled={!inCurrentMonth}
                        style={[
                          styles.miniDayCell,
                          isOtherLogged && styles.miniDayOtherLogged,
                          selected && styles.dayCellSelected,
                          (isStartDay || isEndDay) && styles.dayCellRangeCap,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={format(day, 'MMMM d, yyyy')}
                        accessibilityState={{ selected, disabled: !inCurrentMonth }}
                      >
                        <Text
                          style={[
                            styles.dayNumberText,
                            !inCurrentMonth && styles.dayNumberOutside,
                            isOtherLogged && styles.miniDayOtherLoggedText,
                            selected && styles.dayNumberSelected,
                          ]}
                        >
                          {inCurrentMonth ? format(day, 'd') : ''}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            {/* Validation Error Message */}
            {validationError && (
              <View style={styles.sheetErrorSlot}>
                <Text style={styles.sheetErrorText}>{validationError}</Text>
              </View>
            )}

            {/* Inline Remove Confirmation (Cross-platform) */}
            {confirmRemoveInline && activeEditingLog && (
              <View style={styles.inlineConfirmBox} accessibilityRole="alert">
                <Text style={styles.inlineConfirmText}>
                  {t('track.sheet.confirmRemoveInline')}
                </Text>
                <View style={styles.inlineConfirmActions}>
                  <Pressable
                    onPress={() => setConfirmRemoveInline(false)}
                    disabled={isSubmitting}
                    style={styles.inlineCancelBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t('track.confirmDelete.cancel')}
                  >
                    <Text style={styles.inlineCancelText}>
                      {t('track.confirmDelete.cancel')}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleConfirmDelete}
                    disabled={isSubmitting}
                    style={styles.inlineConfirmDeleteBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t('track.sheet.confirmRemoveAction')}
                  >
                    <Text style={styles.inlineConfirmDeleteText}>
                      {t('track.sheet.confirmRemoveAction')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Sheet Actions */}
            <View style={styles.sheetActionRow}>
              {activeEditingLog && onDelete && (
                <Pressable
                  onPress={() => {
                    triggerKeyHaptic();
                    setConfirmRemoveInline((prev) => !prev);
                  }}
                  disabled={isSubmitting}
                  style={({ pressed }) => [
                    styles.deleteLogBtn,
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('track.sheet.deleteButton')}
                >
                  <Trash2 size={18} color={Colors.danger} />
                </Pressable>
              )}
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  title={t('track.sheet.saveButton')}
                  onPress={handleSave}
                  loading={isSubmitting}
                  disabled={!selectedStart || isSubmitting}
                />
              </View>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// Main Screen Component
// ────────────────────────────────────────────────────────────────────────────

export default function TrackScreen() {
  const { t } = useTranslation();
  const { logs, loading, addLog, editLog, removeLog, removeDate } = usePeriodLogs();

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingLog, setEditingLog] = useState<PeriodLog | null>(null);
  const [initialTappedDay, setInitialTappedDay] = useState<string | null>(null);

  // Cross-platform Day Action / Delete Confirmation modals
  const [tappedLoggedDay, setTappedLoggedDay] = useState<{
    dayStr: string;
    log: PeriodLog;
  } | null>(null);
  const [pendingDeleteLog, setPendingDeleteLog] = useState<PeriodLog | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Prediction engine
  const prediction = useMemo(() => calculateCyclePrediction(logs), [logs]);

  // Calendar weeks for currentMonth (dynamically aligned to starting weekday)
  const calendarWeeks = useMemo(() => {
    return generateCalendarWeeks(currentMonth);
  }, [currentMonth]);

  // Handlers for month navigation
  const prevMonth = useCallback(() => {
    triggerKeyHaptic();
    setCurrentMonth((m) => subMonths(m, 1));
  }, []);

  const nextMonth = useCallback(() => {
    triggerKeyHaptic();
    setCurrentMonth((m) => addMonths(m, 1));
  }, []);

  // Quick-tap day on main calendar
  const handleCalendarDayPress = useCallback(
    (day: Date) => {
      triggerKeyHaptic();
      const existingPeriod = findPeriodForDay(day, logs);

      if (existingPeriod) {
        setTappedLoggedDay({
          dayStr: formatDateKey(day),
          log: existingPeriod,
        });
      } else {
        // Unlogged day: open sheet pre-selected with this day
        setEditingLog(null);
        setInitialTappedDay(formatDateKey(day));
        setSheetVisible(true);
      }
    },
    [logs]
  );

  const openLogSheetForNew = () => {
    triggerKeyHaptic();
    setEditingLog(null);
    setInitialTappedDay(null);
    setSheetVisible(true);
  };

  const openLogSheetForEdit = (log: PeriodLog) => {
    triggerKeyHaptic();
    setEditingLog(log);
    setInitialTappedDay(null);
    setSheetVisible(true);
  };

  const handleSavePeriod = async (
    startDate: string,
    endDate: string | null,
    id?: number
  ) => {
    if (id) {
      await editLog(id, startDate, endDate);
    } else {
      await addLog(startDate, endDate);
    }
  };

  const handleDeletePeriod = async (id: number) => {
    await removeLog(id);
  };

  const handleRemoveSingleDay = async () => {
    if (!tappedLoggedDay) return;
    try {
      setIsDeleting(true);
      await removeDate(tappedLoggedDay.log, tappedLoggedDay.dayStr);
      triggerSuccessHaptic();
      setTappedLoggedDay(null);
    } catch {
      triggerErrorHaptic();
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRemoveEntireTappedPeriod = async () => {
    if (!tappedLoggedDay) return;
    try {
      setIsDeleting(true);
      await removeLog(tappedLoggedDay.log.id);
      triggerSuccessHaptic();
      setTappedLoggedDay(null);
    } catch {
      triggerErrorHaptic();
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteFromList = async () => {
    if (!pendingDeleteLog) return;
    try {
      setIsDeleting(true);
      await removeLog(pendingDeleteLog.id);
      triggerSuccessHaptic();
      setPendingDeleteLog(null);
    } catch {
      triggerErrorHaptic();
    } finally {
      setIsDeleting(false);
    }
  };

  // Next period string formatting
  const nextPeriodText = prediction.hasLoggedPeriods
    ? t('track.aroundDate', { date: prediction.formattedNextDate })
    : t('track.noPredictionYet');

  const nextPeriodSubtext = prediction.hasLoggedPeriods
    ? t('track.likelyRange', { range: prediction.likelyRange })
    : t('track.logFirstPeriodHint');

  // Next period stat pill value
  const getNextPeriodStat = () => {
    if (!prediction.hasLoggedPeriods) return t('track.statNoValue');
    switch (prediction.pillLabel) {
      case 'today':
        return t('track.nextPeriodToday');
      case 'tomorrow':
        return t('track.nextPeriodTomorrow');
      case 'few_days_late':
        return t('track.nextPeriodLate');
      case 'about_n_days':
        return t('track.nextPeriodStatValue', { days: prediction.pillDays });
      default:
        return t('track.statNoValue');
    }
  };

  if (loading) {
    return (
      <ScreenWrapper>
        <AppHeader />
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <>
      <ScreenWrapper scrollable contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <AppHeader />

        {/* Title & Subtitle */}
        <View style={styles.titleSection}>
          <Text style={styles.screenTitle} accessibilityRole="header">
            {t('track.title')}
          </Text>
          <Text style={styles.screenSubtitle}>{t('track.subtitle')}</Text>
        </View>

        {/* ── Main Month Calendar Card ───────────────────────────────── */}
        <View style={styles.calendarCard}>
          {/* Calendar Header with < Month > */}
          <View style={styles.calendarNavRow}>
            <Pressable
              onPress={prevMonth}
              style={styles.navArrow}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
            >
              <ChevronLeft size={22} color={Colors.primary} />
            </Pressable>

            <Text style={styles.navMonthTitle} accessibilityRole="header">
              {format(currentMonth, 'MMMM yyyy')}
            </Text>

            <Pressable
              onPress={nextMonth}
              style={styles.navArrow}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <ChevronRight size={22} color={Colors.primary} />
            </Pressable>
          </View>

          {/* Weekday Row (S M T W T F S) */}
          <View style={styles.weekdaysRow}>
            {WEEKDAYS.map((w, idx) => (
              <Text key={idx} style={styles.weekdayText}>
                {w}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.daysGrid}>
            {calendarWeeks.map((week, weekIdx) => (
              <View key={weekIdx} style={styles.calendarRow}>
                {week.map((day, idx) => {
                  const inCurrentMonth = isSameMonth(day, currentMonth);
                  const isTodayDay = inCurrentMonth && isToday(day);
                  const isLogged = inCurrentMonth && logs.some((l) => isDayInPeriod(day, l));
                  const isPredicted =
                    inCurrentMonth &&
                    !isLogged &&
                    prediction.hasLoggedPeriods &&
                    isDayInPredictedWindow(day, prediction.nextPeriodDate, 2);

                  return (
                    <Pressable
                      key={idx}
                      onPress={() => inCurrentMonth && handleCalendarDayPress(day)}
                      style={[
                        styles.dayCell,
                        isLogged && styles.dayCellLogged,
                        isTodayDay && !isLogged && styles.dayCellToday,
                        isPredicted && styles.dayCellPredicted,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${format(day, 'MMMM d')}${
                        isLogged ? ', period logged' : ''
                      }${isTodayDay ? ', today' : ''}${
                        isPredicted ? ', predicted period day' : ''
                      }`}
                      accessibilityState={{ selected: isLogged }}
                    >
                      <Text
                        style={[
                          styles.dayNumberText,
                          !inCurrentMonth && styles.dayNumberOutside,
                          isLogged && styles.dayNumberLogged,
                          isTodayDay && !isLogged && styles.dayNumberToday,
                          isPredicted && inCurrentMonth && styles.dayNumberPredicted,
                        ]}
                      >
                        {inCurrentMonth ? format(day, 'd') : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          {/* Calendar Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={styles.legendDotLogged} />
              <Text style={styles.legendText}>{t('track.legendLogged')}</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={styles.legendRingToday} />
              <Text style={styles.legendText}>{t('track.legendToday')}</Text>
            </View>
            {prediction.hasLoggedPeriods && (
              <View style={styles.legendItem}>
                <View style={styles.legendDotPredicted} />
                <Text style={styles.legendText}>{t('track.legendPredicted')}</Text>
              </View>
            )}
          </View>
        </View>

        {/* ── Next Period Card ───────────────────────────────────────── */}
        <View style={styles.nextPeriodCard}>
          <View style={styles.nextPeriodTextCol}>
            <Text style={styles.nextPeriodTag}>{t('track.nextPeriodLabel')}</Text>
            <Text style={styles.nextPeriodTitle}>{nextPeriodText}</Text>
            <Text style={styles.nextPeriodSubtitle}>{nextPeriodSubtext}</Text>
          </View>
          <View style={styles.nextPeriodBadge}>
            <CalendarIcon size={22} color={Colors.primary} strokeWidth={2.2} />
          </View>
        </View>

        {/* ── Stat Cards Row ─────────────────────────────────────────── */}
        <View style={styles.statsRow}>
          {/* Average Cycle Card */}
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{t('track.averageCycleLabel')}</Text>
            <Text style={styles.statValue}>
              {prediction.confidence === 'calculated'
                ? t('track.averageCycleValue', { days: prediction.averageCycleLength })
                : t('track.statNoValue')}
            </Text>
            {prediction.confidence !== 'calculated' && (
              <Text style={styles.statHint}>{t('track.needMoreCyclesHint')}</Text>
            )}
          </View>

          {/* Next Period Stat Card */}
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{t('track.nextPeriodStatLabel')}</Text>
            <Text style={styles.statValue}>{getNextPeriodStat()}</Text>
          </View>
        </View>

        {/* ── Logged Periods History (Quick Edit & Remove) ───────────── */}
        {logs.length > 0 && (
          <View style={styles.loggedListCard}>
            <Text style={styles.loggedListTitle} accessibilityRole="header">
              {t('track.loggedPeriodsTitle')}
            </Text>
            <View style={styles.loggedListItems}>
              {logs.map((log, index) => {
                const count = getLogDayCount(log);
                const durationLabel =
                  count === 1
                    ? t('track.singleDayRange')
                    : t('track.multiDayRange', { count });

                return (
                  <View
                    key={log.id}
                    style={[
                      styles.loggedListItem,
                      index < logs.length - 1 && styles.loggedListItemBorder,
                    ]}
                  >
                    <View style={styles.loggedListDot} />
                    <View style={styles.loggedListInfo}>
                      <Text style={styles.loggedListDates}>{formatLogRange(log)}</Text>
                      <Text style={styles.loggedListDuration}>{durationLabel}</Text>
                    </View>
                    <View style={styles.loggedListActions}>
                      <Pressable
                        onPress={() => openLogSheetForEdit(log)}
                        style={({ pressed }) => [
                          styles.loggedActionBtn,
                          pressed && { opacity: 0.7 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('track.editPeriod')}: ${formatLogRange(log)}`}
                      >
                        <Pencil size={16} color={Colors.primary} />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          triggerKeyHaptic();
                          setPendingDeleteLog(log);
                        }}
                        style={({ pressed }) => [
                          styles.loggedActionBtn,
                          styles.loggedRemoveBtn,
                          pressed && { opacity: 0.7 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('track.removePeriodAction')}: ${formatLogRange(log)}`}
                      >
                        <Trash2 size={16} color={Colors.danger} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Spacer for bottom floating button */}
        <View style={{ height: 80 }} />
      </ScreenWrapper>

      {/* ── Sticky Primary Button at Bottom ───────────────────────────── */}
      <View style={styles.stickyButtonContainer}>
        <Pressable
          style={({ pressed }) => [
            styles.floatingLogButton,
            pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
          ]}
          onPress={openLogSheetForNew}
          accessibilityRole="button"
          accessibilityLabel={t('track.logButton')}
        >
          <Pencil size={18} color={Colors.textInverse} strokeWidth={2.2} />
          <Text style={styles.floatingLogButtonText}>{t('track.logButton')}</Text>
        </Pressable>
      </View>

      {/* ── Log/Edit Bottom Sheet ─────────────────────────────────────── */}
      {sheetVisible && (
        <LogPeriodSheet
          key={`${editingLog?.id ?? 'new'}-${initialTappedDay ?? 'none'}`}
          visible={sheetVisible}
          onClose={() => setSheetVisible(false)}
          onSave={handleSavePeriod}
          onDelete={handleDeletePeriod}
          existingLogs={logs}
          editingLog={editingLog}
          initialSelectedDay={initialTappedDay}
        />
      )}

      {/* ── Tapped Logged Calendar Day Modal (Remove date / Edit / Remove period) ── */}
      <Modal
        visible={!!tappedLoggedDay}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (!isDeleting) setTappedLoggedDay(null);
        }}
      >
        <View style={styles.dialogOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!isDeleting) setTappedLoggedDay(null);
            }}
          />
          {tappedLoggedDay && (
            <View
              style={styles.dialogCard}
              accessibilityRole="alert"
              accessibilityViewIsModal
            >
              <View style={styles.dialogIconBadge}>
                <CalendarIcon size={22} color={Colors.primary} strokeWidth={2} />
              </View>
              <Text style={styles.dialogTitle}>
                {t('track.dayActionTitle', {
                  date: format(parseISO(tappedLoggedDay.dayStr), 'MMM d, yyyy'),
                })}
              </Text>
              <Text style={styles.dialogSubtitle}>
                {t('track.dayActionSubtitle', {
                  range: formatLogRange(tappedLoggedDay.log),
                })}
              </Text>

              <View style={styles.dialogActions}>
                <Pressable
                  onPress={handleRemoveSingleDay}
                  disabled={isDeleting}
                  style={({ pressed }) => [
                    styles.dialogDangerButton,
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('track.removeDateAction', {
                    date: format(parseISO(tappedLoggedDay.dayStr), 'MMM d'),
                  })}
                >
                  <Trash2 size={16} color={Colors.textInverse} />
                  <Text style={styles.dialogDangerButtonText}>
                    {t('track.removeDateAction', {
                      date: format(parseISO(tappedLoggedDay.dayStr), 'MMM d'),
                    })}
                  </Text>
                </Pressable>

                {getLogDayCount(tappedLoggedDay.log) > 1 && (
                  <Pressable
                    onPress={handleRemoveEntireTappedPeriod}
                    disabled={isDeleting}
                    style={({ pressed }) => [
                      styles.dialogOutlineDangerButton,
                      pressed && { opacity: 0.8 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('track.removeEntirePeriod')}
                  >
                    <Text style={styles.dialogOutlineDangerText}>
                      {t('track.removeEntirePeriod')}
                    </Text>
                  </Pressable>
                )}

                <PrimaryButton
                  title={t('track.editPeriod')}
                  onPress={() => {
                    const targetLog = tappedLoggedDay.log;
                    setTappedLoggedDay(null);
                    openLogSheetForEdit(targetLog);
                  }}
                  variant="secondary"
                  disabled={isDeleting}
                  style={styles.dialogSecondaryBtn}
                />

                <Pressable
                  onPress={() => setTappedLoggedDay(null)}
                  disabled={isDeleting}
                  style={styles.dialogCancelLink}
                  accessibilityRole="button"
                  accessibilityLabel={t('track.confirmDelete.cancel')}
                >
                  <Text style={styles.dialogCancelLinkText}>
                    {t('track.confirmDelete.cancel')}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* ── Confirm Delete Period Modal (from Logged Periods list) ─────── */}
      <Modal
        visible={!!pendingDeleteLog}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (!isDeleting) setPendingDeleteLog(null);
        }}
      >
        <View style={styles.dialogOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!isDeleting) setPendingDeleteLog(null);
            }}
          />
          {pendingDeleteLog && (
            <View
              style={styles.dialogCard}
              accessibilityRole="alert"
              accessibilityViewIsModal
            >
              <View style={[styles.dialogIconBadge, { backgroundColor: Colors.dangerLight }]}>
                <AlertTriangle size={22} color={Colors.danger} strokeWidth={2} />
              </View>
              <Text style={styles.dialogTitle}>{t('track.confirmDelete.title')}</Text>
              <Text style={styles.dialogSubtitle}>
                {t('track.confirmDelete.message', {
                  range: formatLogRange(pendingDeleteLog),
                })}
              </Text>

              <View style={styles.dialogActions}>
                <Pressable
                  onPress={handleConfirmDeleteFromList}
                  disabled={isDeleting}
                  style={({ pressed }) => [
                    styles.dialogDangerButton,
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('track.confirmDelete.confirm')}
                >
                  <Text style={styles.dialogDangerButtonText}>
                    {t('track.confirmDelete.confirm')}
                  </Text>
                </Pressable>

                <PrimaryButton
                  title={t('track.confirmDelete.cancel')}
                  onPress={() => setPendingDeleteLog(null)}
                  variant="secondary"
                  disabled={isDeleting}
                  style={styles.dialogSecondaryBtn}
                />
              </View>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Styles
// ────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: Layout.tabBarHeight + 36,
  },
  titleSection: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  screenTitle: {
    fontSize: 22,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 4,
  },
  screenSubtitle: {
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
  },

  // ── Main Calendar Card
  calendarCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  calendarNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  navArrow: {
    width: 36,
    height: 36,
    borderRadius: Radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navMonthTitle: {
    fontSize: 16,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: Spacing.xs,
    paddingHorizontal: 4,
  },
  weekdayText: {
    width: 38,
    textAlign: 'center',
    fontSize: 12,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  daysGrid: {
    gap: 6,
  },
  calendarRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  dayCell: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellLogged: {
    backgroundColor: Colors.primary,
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: Colors.text,
  },
  dayCellPredicted: {
    backgroundColor: Colors.primaryLight,
  },
  dayNumberText: {
    fontSize: 13,
    fontFamily: Typography.family.medium,
    color: Colors.text,
  },
  dayNumberOutside: {
    color: 'transparent',
  },
  dayNumberLogged: {
    color: Colors.textInverse,
    fontWeight: '700',
  },
  dayNumberToday: {
    color: Colors.text,
    fontWeight: '700',
  },
  dayNumberPredicted: {
    color: Colors.primary,
    fontWeight: '600',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDotLogged: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: Colors.primary,
  },
  legendRingToday: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: Colors.text,
  },
  legendDotPredicted: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: Colors.primaryMuted,
  },
  legendText: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
  },

  // ── Next Period Card
  nextPeriodCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
    ...Shadows.soft,
  },
  nextPeriodTextCol: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  nextPeriodTag: {
    fontSize: 12,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.primary,
    marginBottom: 4,
  },
  nextPeriodTitle: {
    fontSize: 17,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 3,
  },
  nextPeriodSubtitle: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  nextPeriodBadge: {
    width: 44,
    height: 44,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Stat Cards
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    minHeight: 88,
    justifyContent: 'center',
    ...Shadows.soft,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 18,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
  },
  statHint: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
    color: Colors.textMuted,
    marginTop: 2,
  },

  // ── Logged Periods Card
  loggedListCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.soft,
  },
  loggedListTitle: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  loggedListItems: {
    gap: 2,
  },
  loggedListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  loggedListItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  loggedListDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
    marginRight: 12,
  },
  loggedListInfo: {
    flex: 1,
  },
  loggedListDates: {
    fontSize: 14,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.text,
  },
  loggedListDuration: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  loggedListActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loggedActionBtn: {
    width: Layout.minTouchTarget,
    height: Layout.minTouchTarget,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loggedRemoveBtn: {
    backgroundColor: Colors.dangerLight,
  },

  // ── Floating / Sticky Button
  stickyButtonContainer: {
    position: 'absolute',
    bottom: Layout.tabBarHeight + 12,
    left: 20,
    right: 20,
    maxWidth: Layout.maxContentWidth,
    alignSelf: 'center',
    zIndex: 90,
  },
  floatingLogButton: {
    height: 50,
    backgroundColor: Colors.primary,
    borderRadius: Radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.floating,
  },
  floatingLogButtonText: {
    fontSize: 15,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.textInverse,
  },

  // ── Bottom Sheet
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: Colors.overlay,
  },
  sheetContent: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    padding: Spacing.lg,
    paddingBottom: Math.max(Spacing.xl, 30),
    maxHeight: '90%',
    ...Shadows.floating,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: Radii.full,
    backgroundColor: Colors.border,
    marginBottom: Spacing.md,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  sheetTitle: {
    fontSize: 18,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 2,
  },
  sheetSubtitle: {
    fontSize: 13,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: Radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceMuted,
  },
  savedChipsSection: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  savedChipsLabel: {
    fontSize: 11,
    fontFamily: Typography.family.semiBold,
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  savedChipsRow: {
    gap: 8,
    paddingBottom: 4,
  },
  savedLogChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 36,
  },
  savedLogChipText: {
    fontSize: 12,
    fontFamily: Typography.family.semiBold,
    color: Colors.primary,
  },
  rangePreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.sm,
    marginVertical: Spacing.sm,
  },
  rangePreviewCol: {
    flex: 1,
    paddingHorizontal: Spacing.xs,
  },
  rangeDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.border,
  },
  rangeLabel: {
    fontSize: 11,
    fontFamily: Typography.family.semiBold,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  rangeValue: {
    fontSize: 13,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.primary,
  },
  miniDayCell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniDayOtherLogged: {
    borderWidth: 1,
    borderColor: Colors.primaryMuted,
    backgroundColor: Colors.surfaceTint,
  },
  miniDayOtherLoggedText: {
    color: Colors.primaryDark,
    fontWeight: '600',
  },
  dayCellSelected: {
    backgroundColor: Colors.primaryLight,
  },
  dayCellRangeCap: {
    backgroundColor: Colors.primary,
  },
  dayNumberSelected: {
    color: Colors.textInverse,
    fontWeight: '700',
  },
  sheetErrorSlot: {
    backgroundColor: Colors.dangerLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.sm,
    marginVertical: Spacing.xs,
  },
  sheetErrorText: {
    fontSize: 12,
    fontFamily: Typography.family.medium,
    color: Colors.danger,
    textAlign: 'center',
  },
  successToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.successLight,
    padding: Spacing.sm,
    borderRadius: Radii.md,
    marginBottom: Spacing.sm,
  },
  successToastText: {
    fontSize: 13,
    fontFamily: Typography.family.medium,
    color: Colors.success,
  },
  inlineConfirmBox: {
    backgroundColor: Colors.dangerLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#FECDCA',
    padding: Spacing.sm,
    marginTop: Spacing.sm,
  },
  inlineConfirmText: {
    fontSize: 13,
    fontFamily: Typography.family.semiBold,
    color: Colors.danger,
    marginBottom: 8,
    textAlign: 'center',
  },
  inlineConfirmActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  inlineCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radii.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 38,
    justifyContent: 'center',
  },
  inlineCancelText: {
    fontSize: 13,
    fontFamily: Typography.family.medium,
    color: Colors.text,
  },
  inlineConfirmDeleteBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radii.full,
    backgroundColor: Colors.danger,
    minHeight: 38,
    justifyContent: 'center',
  },
  inlineConfirmDeleteText: {
    fontSize: 13,
    fontFamily: Typography.family.semiBold,
    color: Colors.textInverse,
  },
  sheetActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  deleteLogBtn: {
    width: 48,
    height: 48,
    borderRadius: Radii.md,
    backgroundColor: Colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Cross-Platform Dialog Modals
  dialogOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xxl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    alignItems: 'center',
    ...Shadows.floating,
  },
  dialogIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  dialogTitle: {
    fontSize: 18,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 6,
  },
  dialogSubtitle: {
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  dialogActions: {
    width: '100%',
    gap: 10,
  },
  dialogDangerButton: {
    minHeight: 48,
    borderRadius: Radii.full,
    backgroundColor: Colors.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  dialogDangerButtonText: {
    fontSize: 15,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.textInverse,
  },
  dialogOutlineDangerButton: {
    minHeight: 46,
    borderRadius: Radii.full,
    backgroundColor: Colors.dangerLight,
    borderWidth: 1,
    borderColor: '#FECDCA',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  dialogOutlineDangerText: {
    fontSize: 14,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.danger,
  },
  dialogSecondaryBtn: {
    minHeight: 48,
  },
  dialogCancelLink: {
    minHeight: Layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogCancelLinkText: {
    fontSize: 14,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
});
