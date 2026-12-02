import { useState, useEffect, useCallback } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { PeriodLog } from '../schema';
import {
  getAllPeriodLogs,
  addPeriodLog,
  updatePeriodLog,
  deletePeriodLog,
} from '../repositories/periodRepository';
import { removeDateFromPeriod } from '@/lib/periodLogic';

// Lightweight subscription set so Home & Track update live when period logs change
const periodLogListeners = new Set<() => void>();

function notifyPeriodLogListeners() {
  for (const listener of periodLogListeners) {
    listener();
  }
}

export function usePeriodLogs() {
  const db = useSQLiteContext();
  const [logs, setLogs] = useState<PeriodLog[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    try {
      const data = await getAllPeriodLogs(db);
      setLogs(data);
    } catch (err) {
      console.error('Failed to load period logs:', err);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    let isMounted = true;
    const listener = () => {
      if (isMounted) {
        fetchLogs();
      }
    };
    periodLogListeners.add(listener);

    getAllPeriodLogs(db)
      .then((data) => {
        if (isMounted) {
          setLogs(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load period logs:', err);
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
      periodLogListeners.delete(listener);
    };
  }, [db, fetchLogs]);

  const refreshLogs = useCallback(async () => {
    setLoading(true);
    await fetchLogs();
  }, [fetchLogs]);

  const addLog = useCallback(
    async (startDate: string, endDate: string | null = null) => {
      await addPeriodLog(db, startDate, endDate);
      notifyPeriodLogListeners();
    },
    [db]
  );

  const editLog = useCallback(
    async (id: number, startDate: string, endDate: string | null = null) => {
      await updatePeriodLog(db, id, startDate, endDate);
      notifyPeriodLogListeners();
    },
    [db]
  );

  const removeLog = useCallback(
    async (id: number) => {
      await deletePeriodLog(db, id);
      notifyPeriodLogListeners();
    },
    [db]
  );

  const removeDate = useCallback(
    async (log: PeriodLog, targetDateStr: string) => {
      const plan = removeDateFromPeriod(log, targetDateStr);
      if (plan.action === 'none') return;

      if (plan.action === 'delete') {
        await deletePeriodLog(db, log.id);
      } else if (plan.action === 'update') {
        await updatePeriodLog(db, log.id, plan.startDate, plan.endDate);
      } else if (plan.action === 'split') {
        await updatePeriodLog(db, log.id, plan.first.startDate, plan.first.endDate);
        await addPeriodLog(db, plan.second.startDate, plan.second.endDate);
      }

      notifyPeriodLogListeners();
    },
    [db]
  );

  return { logs, loading, refreshLogs, addLog, editLog, removeLog, removeDate };
}
