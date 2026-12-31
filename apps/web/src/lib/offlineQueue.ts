import { useCallback, useEffect, useState } from 'react';
import { foodSupplyService } from '@/services/foodSupplyService';

const STORAGE_KEY = 'fo_offline_queue_v1';

export type OfflineActionItem =
  | {
      id: string;
      kind: 'delivery_checkpoint';
      label: string;
      createdAt: string;
      batchId: string;
      payload: {
        location: string;
        temperatureC: number;
        notes: string;
        arrivedAtSchool: boolean;
        attachmentUrl?: string | null;
      };
    }
  | {
      id: string;
      kind: 'warehouse_check';
      label: string;
      createdAt: string;
      warehouseId: string;
      payload: {
        currentTempC: number;
        humidityPercent: number;
        notes?: string;
      };
    };

export type NewOfflineAction =
  | Omit<Extract<OfflineActionItem, { kind: 'delivery_checkpoint' }>, 'id' | 'createdAt'>
  | Omit<Extract<OfflineActionItem, { kind: 'warehouse_check' }>, 'id' | 'createdAt'>;

export function getOfflineQueue(): OfflineActionItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineActionItem[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: readonly OfflineActionItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('fo-offline-queue-changed'));
  } catch {
    // ignore quota errors
  }
}

export function enqueueOfflineAction(action: NewOfflineAction): OfflineActionItem {
  const item: OfflineActionItem = {
    ...action,
    id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [...getOfflineQueue(), item];
  saveOfflineQueue(next);
  return item;
}

export function removeOfflineAction(id: string): void {
  const next = getOfflineQueue().filter((x) => x.id !== id);
  saveOfflineQueue(next);
}

export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  const queue = getOfflineQueue();
  if (queue.length === 0 || !navigator.onLine) {
    return { synced: 0, remaining: queue.length };
  }

  let synced = 0;
  const stillPending: OfflineActionItem[] = [];

  for (const item of queue) {
    try {
      if (item.kind === 'delivery_checkpoint') {
        await foodSupplyService.addDeliveryCheckpoint(item.batchId, item.payload);
      } else {
        await foodSupplyService.updateWarehouseCheck(item.warehouseId, item.payload);
      }
      synced += 1;
    } catch {
      stillPending.push(item);
    }
  }

  saveOfflineQueue(stillPending);
  return { synced, remaining: stillPending.length };
}

export function useOfflineQueue() {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingCount, setPendingCount] = useState<number>(() => getOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || getOfflineQueue().length === 0) return { synced: 0, remaining: getOfflineQueue().length };
    setSyncing(true);
    try {
      return await flushOfflineQueue();
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const refreshCount = () => setPendingCount(getOfflineQueue().length);
    const handleOnline = () => {
      setOnline(true);
      void syncNow();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('fo-offline-queue-changed', refreshCount);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('fo-offline-queue-changed', refreshCount);
    };
  }, [syncNow]);

  return { online, pendingCount, syncing, syncNow };
}
