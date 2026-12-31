import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { AuthenticatedUserDto } from '../repositories/foodSupplyRepository.js';

export type RealtimeEventType =
  | 'DELIVERY_CHECKPOINT'
  | 'TEMP_ALERT'
  | 'RECALL_ALERT'
  | 'INCIDENT_LOCKDOWN'
  | 'LEDGER_SEALED'
  | 'TENDER_UPDATED';

export type RealtimeSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface RealtimeEventPayload {
  id: string;
  type: RealtimeEventType;
  severity: RealtimeSeverity;
  title: string;
  message: string;
  schoolId?: string | null;
  supplierId?: string | null;
  batchId?: string | null;
  batchCode?: string | null;
  temperatureC?: number | null;
  lat?: number | null;
  lng?: number | null;
  timestamp: string;
}

interface SseClient {
  id: string;
  actor: AuthenticatedUserDto;
  res: Response;
  heartbeatTimer: NodeJS.Timeout;
}

const MAX_RECENT_EVENTS = 40;
const recentEvents: RealtimeEventPayload[] = [];
const activeClients = new Map<string, SseClient>();

function canActorReceiveEvent(
  actor: AuthenticatedUserDto,
  event: RealtimeEventPayload,
): boolean {
  if (
    actor.role === 'SYSTEM_ADMIN' ||
    actor.role === 'REGULATOR' ||
    actor.role === 'INSPECTOR'
  ) {
    return true;
  }
  if (event.type === 'RECALL_ALERT' || event.type === 'INCIDENT_LOCKDOWN') {
    if (actor.schoolId && event.schoolId && actor.schoolId !== event.schoolId) {
      return false;
    }
    if (actor.supplierId && event.supplierId && actor.supplierId !== event.supplierId) {
      return false;
    }
    return true;
  }
  if (actor.schoolId && event.schoolId && actor.schoolId !== event.schoolId) {
    return false;
  }
  if (actor.supplierId && event.supplierId && actor.supplierId !== event.supplierId) {
    return false;
  }
  return true;
}

function writeSseFrame(res: Response, eventName: string, data: unknown): void {
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export function registerSseClient(
  req: Request,
  res: Response,
  actor: AuthenticatedUserDto,
): void {
  const clientId = `sse-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  req.setTimeout(0);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  writeSseFrame(res, 'connected', {
    clientId,
    connectedAt: new Date().toISOString(),
    recentCount: getRecentEventsForActor(actor).length,
  });

  const heartbeatTimer = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      removeClient(clientId);
    }
  }, 25_000);
  heartbeatTimer.unref();

  activeClients.set(clientId, { id: clientId, actor, res, heartbeatTimer });

  req.on('close', () => {
    removeClient(clientId);
  });
}

function removeClient(clientId: string): void {
  const client = activeClients.get(clientId);
  if (!client) return;
  clearInterval(client.heartbeatTimer);
  activeClients.delete(clientId);
}

export function publishRealtimeEvent(
  input: Omit<RealtimeEventPayload, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
  },
): RealtimeEventPayload {
  const event: RealtimeEventPayload = {
    id: input.id ?? `evt-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    type: input.type,
    severity: input.severity,
    title: input.title,
    message: input.message,
    schoolId: input.schoolId ?? null,
    supplierId: input.supplierId ?? null,
    batchId: input.batchId ?? null,
    batchCode: input.batchCode ?? null,
    temperatureC: input.temperatureC ?? null,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    timestamp: input.timestamp ?? new Date().toISOString(),
  };

  recentEvents.unshift(event);
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.length = MAX_RECENT_EVENTS;
  }

  for (const client of activeClients.values()) {
    if (!canActorReceiveEvent(client.actor, event)) continue;
    try {
      writeSseFrame(client.res, 'fo-event', event);
    } catch {
      removeClient(client.id);
    }
  }

  return event;
}

export function getRecentEventsForActor(
  actor: AuthenticatedUserDto,
  limit = 15,
): RealtimeEventPayload[] {
  return recentEvents
    .filter((evt) => canActorReceiveEvent(actor, evt))
    .slice(0, limit);
}

export function getActiveSseClientCount(): number {
  return activeClients.size;
}

export function closeAllRealtimeClients(): void {
  for (const [id, client] of activeClients.entries()) {
    clearInterval(client.heartbeatTimer);
    try {
      client.res.end();
    } catch {
      // ignore already closed socket
    }
    activeClients.delete(id);
  }
}
