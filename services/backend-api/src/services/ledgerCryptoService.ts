import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';

export type LedgerRecordType =
  | 'TRACEABILITY_STEP'
  | 'KITCHEN_INSPECTION'
  | 'FOOD_SAMPLE'
  | 'BATCH_RECALL'
  | 'INCIDENT_LOCKDOWN';

export interface LedgerEntryDto {
  seqNo: number;
  id: string;
  recordType: LedgerRecordType;
  recordId: string;
  schoolId: string | null;
  batchId: string | null;
  batchCode: string | null;
  payloadSnapshot: Record<string, unknown>;
  payloadHash: string;
  prevHash: string;
  entryHash: string;
  signatureB64: string;
  keyId: string;
  actorName: string;
  createdAt: string;
  status: 'VERIFIED' | 'TAMPERED';
  tamperReason?: string;
}

export type TamperIssueType =
  | 'PREV_HASH_MISMATCH'
  | 'PAYLOAD_HASH_MISMATCH'
  | 'ENTRY_HASH_MISMATCH'
  | 'INVALID_SIGNATURE'
  | 'SOURCE_MODIFIED'
  | 'SOURCE_DELETED';

export interface LedgerTamperIssue {
  seqNo: number;
  entryId: string;
  recordType: LedgerRecordType;
  recordId: string;
  batchCode: string | null;
  tamperType: TamperIssueType;
  message: string;
}

export interface LedgerVerificationResultDto {
  intact: boolean;
  totalBlocks: number;
  verifiedBlocks: number;
  tamperedBlocks: number;
  keyId: string;
  algorithm: string;
  publicKeyFingerprint: string;
  verifiedAt: string;
  issues: LedgerTamperIssue[];
  blocks: LedgerEntryDto[];
}

export interface BatchLedgerProofDto {
  intact: boolean;
  blockCount: number;
  latestHash: string | null;
  keyId: string;
  publicKeyFingerprint: string;
  algorithm: string;
  verifiedAt: string;
}

const DEFAULT_KEY_ID = 'fo-ecdsa-p256-v1';
const DEFAULT_ALGORITHM = 'ECDSA-P256-SHA256';
const GENESIS_PREV_HASH = 'GENESIS';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function normalizeValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Number(value.toFixed(6)) : null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeValue(item));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = normalizeValue(obj[key]);
    }
    return sorted;
  }
  return String(value);
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalizeValue(value));
}

interface SystemKeyRow {
  key_id: string;
  algorithm: string;
  public_key_pem: string;
  private_key_pem: string;
}

export function ensureSigningKey(): {
  keyId: string;
  algorithm: string;
  publicKeyPem: string;
  privateKeyPem: string;
  publicKeyFingerprint: string;
} {
  const db = openDatabase();
  let row = db
    .prepare(
      `SELECT key_id, algorithm, public_key_pem, private_key_pem
       FROM system_keys WHERE key_id = ?`,
    )
    .get(DEFAULT_KEY_ID) as unknown as SystemKeyRow | undefined;

  if (!row) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    db.prepare(
      `INSERT OR IGNORE INTO system_keys (key_id, algorithm, public_key_pem, private_key_pem, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(DEFAULT_KEY_ID, DEFAULT_ALGORITHM, publicKey, privateKey, new Date().toISOString());

    row = db
      .prepare(
        `SELECT key_id, algorithm, public_key_pem, private_key_pem
         FROM system_keys WHERE key_id = ?`,
      )
      .get(DEFAULT_KEY_ID) as unknown as SystemKeyRow;
  }

  return {
    keyId: row.key_id,
    algorithm: row.algorithm,
    publicKeyPem: row.public_key_pem,
    privateKeyPem: row.private_key_pem,
    publicKeyFingerprint: sha256Hex(row.public_key_pem).slice(0, 16).toUpperCase(),
  };
}

function getKeyById(keyId: string): SystemKeyRow | null {
  const db = openDatabase();
  const row = db
    .prepare(
      `SELECT key_id, algorithm, public_key_pem, private_key_pem
       FROM system_keys WHERE key_id = ?`,
    )
    .get(keyId) as unknown as SystemKeyRow | undefined;
  return row ?? null;
}

export function buildSourcePayload(
  recordType: LedgerRecordType,
  recordId: string,
): Record<string, unknown> | null {
  const db = openDatabase();
  switch (recordType) {
    case 'TRACEABILITY_STEP': {
      const r = db
        .prepare(
          `SELECT id, batch_id, step_order, stage_name, actor_name, actor_role,
                  event_time, location, notes, document_code, status
           FROM traceability_steps WHERE id = ?`,
        )
        .get(recordId) as unknown as Record<string, unknown> | undefined;
      return r ? (normalizeValue(r) as Record<string, unknown>) : null;
    }
    case 'KITCHEN_INSPECTION': {
      const r = db
        .prepare(
          `SELECT id, school_id, inspection_date, step_number, batch_id, dish_name,
                  check_time, sensory_result, temp_c, hygiene_status, notes, inspector_name
           FROM kitchen_inspections WHERE id = ?`,
        )
        .get(recordId) as unknown as Record<string, unknown> | undefined;
      return r ? (normalizeValue(r) as Record<string, unknown>) : null;
    }
    case 'FOOD_SAMPLE': {
      const r = db
        .prepare(
          `SELECT id, school_id, sample_date, dish_name, meal_period, weight_grams,
                  seal_code, cabinet_temp_c, sealed_at, sealed_by
           FROM food_samples WHERE id = ?`,
        )
        .get(recordId) as unknown as Record<string, unknown> | undefined;
      return r ? (normalizeValue(r) as Record<string, unknown>) : null;
    }
    case 'BATCH_RECALL': {
      const r = db
        .prepare(
          `SELECT id, recall_code, batch_id, batch_code, severity, reason,
                  locked_quantity, initiated_by_name, created_at
           FROM batch_recalls WHERE id = ?`,
        )
        .get(recordId) as unknown as Record<string, unknown> | undefined;
      return r ? (normalizeValue(r) as Record<string, unknown>) : null;
    }
    case 'INCIDENT_LOCKDOWN': {
      const r = db
        .prepare(
          `SELECT id, incident_code, school_id, meal_date, affected_count, severity,
                  lockdown_applied, lockdown_summary_json, reported_by_name
           FROM food_incidents WHERE id = ?`,
        )
        .get(recordId) as unknown as Record<string, unknown> | undefined;
      return r ? (normalizeValue(r) as Record<string, unknown>) : null;
    }
    default:
      return null;
  }
}

interface RawLedgerRow {
  seq_no: number;
  id: string;
  record_type: LedgerRecordType;
  record_id: string;
  school_id: string | null;
  batch_id: string | null;
  batch_code: string | null;
  payload_snapshot_json: string;
  payload_hash: string;
  prev_hash: string;
  entry_hash: string;
  signature_b64: string;
  key_id: string;
  actor_name: string;
  created_at: string;
}

function computeEntryHash(input: {
  recordType: LedgerRecordType;
  recordId: string;
  payloadHash: string;
  prevHash: string;
  createdAt: string;
  actorName: string;
}): string {
  return sha256Hex(
    canonicalJson({
      actorName: input.actorName,
      createdAt: input.createdAt,
      payloadHash: input.payloadHash,
      prevHash: input.prevHash,
      recordId: input.recordId,
      recordType: input.recordType,
    }),
  );
}

export function appendLedgerEntry(input: {
  recordType: LedgerRecordType;
  recordId: string;
  schoolId?: string | null;
  batchId?: string | null;
  batchCode?: string | null;
  payload?: Record<string, unknown>;
  actorName: string;
  createdAt?: string;
}): LedgerEntryDto {
  const db = openDatabase();
  const key = ensureSigningKey();

  const sourcePayload =
    input.payload ?? buildSourcePayload(input.recordType, input.recordId) ?? {
      id: input.recordId,
    };
  const payloadCanonical = canonicalJson(sourcePayload);
  const payloadHash = sha256Hex(payloadCanonical);

  const prevRow = db
    .prepare(
      `SELECT entry_hash FROM integrity_ledger ORDER BY seq_no DESC LIMIT 1`,
    )
    .get() as unknown as { entry_hash: string } | undefined;
  const prevHash = prevRow?.entry_hash ?? GENESIS_PREV_HASH;

  const createdAt = input.createdAt ?? new Date().toISOString();
  const entryHash = computeEntryHash({
    recordType: input.recordType,
    recordId: input.recordId,
    payloadHash,
    prevHash,
    createdAt,
    actorName: input.actorName,
  });

  const signatureB64 = crypto
    .sign('sha256', Buffer.from(entryHash, 'utf8'), key.privateKeyPem)
    .toString('base64');

  const id = uid('ldg');
  const info = db
    .prepare(
      `INSERT INTO integrity_ledger (
        id, record_type, record_id, school_id, batch_id, batch_code,
        payload_snapshot_json, payload_hash, prev_hash, entry_hash,
        signature_b64, key_id, actor_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.recordType,
      input.recordId,
      input.schoolId ?? null,
      input.batchId ?? null,
      input.batchCode ?? null,
      payloadCanonical,
      payloadHash,
      prevHash,
      entryHash,
      signatureB64,
      key.keyId,
      input.actorName,
      createdAt,
    );

  return {
    seqNo: Number(info.lastInsertRowid),
    id,
    recordType: input.recordType,
    recordId: input.recordId,
    schoolId: input.schoolId ?? null,
    batchId: input.batchId ?? null,
    batchCode: input.batchCode ?? null,
    payloadSnapshot: JSON.parse(payloadCanonical) as Record<string, unknown>,
    payloadHash,
    prevHash,
    entryHash,
    signatureB64,
    keyId: key.keyId,
    actorName: input.actorName,
    createdAt,
    status: 'VERIFIED',
  };
}

export function seedInitialLedgerIfEmpty(): void {
  const db = openDatabase();
  ensureSigningKey();
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM integrity_ledger`)
    .get() as unknown as { cnt: number };
  if (countRow.cnt > 0) return;

  const steps = db
    .prepare(
      `SELECT ts.id, ts.batch_id, ts.actor_name, ts.event_time, fb.school_id, fb.batch_code
       FROM traceability_steps ts
       JOIN food_batches fb ON fb.id = ts.batch_id
       ORDER BY ts.event_time ASC, ts.step_order ASC`,
    )
    .all() as unknown as Array<{
    id: string;
    batch_id: string;
    actor_name: string;
    event_time: string;
    school_id: string;
    batch_code: string;
  }>;

  for (const s of steps) {
    const payload = buildSourcePayload('TRACEABILITY_STEP', s.id);
    if (!payload) continue;
    appendLedgerEntry({
      recordType: 'TRACEABILITY_STEP',
      recordId: s.id,
      schoolId: s.school_id,
      batchId: s.batch_id,
      batchCode: s.batch_code,
      payload,
      actorName: s.actor_name,
      createdAt: s.event_time,
    });
  }

  const inspections = db
    .prepare(
      `SELECT id, school_id, batch_id, inspector_name, created_at
       FROM kitchen_inspections ORDER BY inspection_date ASC, step_number ASC`,
    )
    .all() as unknown as Array<{
    id: string;
    school_id: string;
    batch_id: string | null;
    inspector_name: string;
    created_at: string;
  }>;

  for (const insp of inspections) {
    const payload = buildSourcePayload('KITCHEN_INSPECTION', insp.id);
    if (!payload) continue;
    let batchCode: string | null = null;
    if (insp.batch_id) {
      const b = db
        .prepare(`SELECT batch_code FROM food_batches WHERE id = ?`)
        .get(insp.batch_id) as unknown as { batch_code: string } | undefined;
      batchCode = b?.batch_code ?? null;
    }
    appendLedgerEntry({
      recordType: 'KITCHEN_INSPECTION',
      recordId: insp.id,
      schoolId: insp.school_id,
      batchId: insp.batch_id,
      batchCode,
      payload,
      actorName: insp.inspector_name,
      createdAt: insp.created_at,
    });
  }

  const samples = db
    .prepare(
      `SELECT id, school_id, sealed_by, sealed_at
       FROM food_samples ORDER BY sample_date ASC, sealed_at ASC`,
    )
    .all() as unknown as Array<{
    id: string;
    school_id: string;
    sealed_by: string;
    sealed_at: string;
  }>;

  for (const smp of samples) {
    const payload = buildSourcePayload('FOOD_SAMPLE', smp.id);
    if (!payload) continue;
    appendLedgerEntry({
      recordType: 'FOOD_SAMPLE',
      recordId: smp.id,
      schoolId: smp.school_id,
      payload,
      actorName: smp.sealed_by,
      createdAt: smp.sealed_at,
    });
  }
}

export const ledgerCryptoService = {
  ensureSigningKey,
  appendLedgerEntry,
  buildSourcePayload,
  seedInitialLedgerIfEmpty,

  safeSealRecord(input: {
    recordType: LedgerRecordType;
    recordId: string;
    schoolId?: string | null;
    batchId?: string | null;
    batchCode?: string | null;
    actorName: string;
    createdAt?: string;
  }): LedgerEntryDto | null {
    try {
      seedInitialLedgerIfEmpty();
      const payload = buildSourcePayload(input.recordType, input.recordId);
      if (!payload) return null;
      return appendLedgerEntry({
        ...input,
        payload,
      });
    } catch {
      return null;
    }
  },

  verifyIntegrityChain(filters?: {
    schoolId?: string;
    batchCode?: string;
  }): LedgerVerificationResultDto {
    seedInitialLedgerIfEmpty();
    const db = openDatabase();
    const key = ensureSigningKey();

    const rows = db
      .prepare(
        `SELECT seq_no, id, record_type, record_id, school_id, batch_id, batch_code,
                payload_snapshot_json, payload_hash, prev_hash, entry_hash,
                signature_b64, key_id, actor_name, created_at
         FROM integrity_ledger
         ORDER BY seq_no ASC`,
      )
      .all() as unknown as RawLedgerRow[];

    const issues: LedgerTamperIssue[] = [];
    const blocks: LedgerEntryDto[] = [];
    let expectedPrevHash = GENESIS_PREV_HASH;
    let verifiedCount = 0;

    for (const row of rows) {
      let blockIssue: LedgerTamperIssue | null = null;

      if (row.prev_hash !== expectedPrevHash) {
        blockIssue = {
          seqNo: row.seq_no,
          entryId: row.id,
          recordType: row.record_type,
          recordId: row.record_id,
          batchCode: row.batch_code,
          tamperType: 'PREV_HASH_MISMATCH',
          message: `Liên kết prev_hash của khối #${row.seq_no} không khớp với khối liền trước.`,
        };
      }

      if (!blockIssue) {
        const snapshotHash = sha256Hex(row.payload_snapshot_json);
        if (snapshotHash !== row.payload_hash) {
          blockIssue = {
            seqNo: row.seq_no,
            entryId: row.id,
            recordType: row.record_type,
            recordId: row.record_id,
            batchCode: row.batch_code,
            tamperType: 'PAYLOAD_HASH_MISMATCH',
            message: `Mã băm payload của khối #${row.seq_no} đã bị sửa đổi trực tiếp trong sổ cái.`,
          };
        }
      }

      if (!blockIssue) {
        const recomputedEntryHash = computeEntryHash({
          recordType: row.record_type,
          recordId: row.record_id,
          payloadHash: row.payload_hash,
          prevHash: row.prev_hash,
          createdAt: row.created_at,
          actorName: row.actor_name,
        });
        if (recomputedEntryHash !== row.entry_hash) {
          blockIssue = {
            seqNo: row.seq_no,
            entryId: row.id,
            recordType: row.record_type,
            recordId: row.record_id,
            batchCode: row.batch_code,
            tamperType: 'ENTRY_HASH_MISMATCH',
            message: `Mã băm entry_hash của khối #${row.seq_no} không hợp lệ.`,
          };
        }
      }

      if (!blockIssue) {
        const signingKey = getKeyById(row.key_id);
        let signatureValid = false;
        if (signingKey) {
          try {
            signatureValid = crypto.verify(
              'sha256',
              Buffer.from(row.entry_hash, 'utf8'),
              signingKey.public_key_pem,
              Buffer.from(row.signature_b64, 'base64'),
            );
          } catch {
            signatureValid = false;
          }
        }
        if (!signatureValid) {
          blockIssue = {
            seqNo: row.seq_no,
            entryId: row.id,
            recordType: row.record_type,
            recordId: row.record_id,
            batchCode: row.batch_code,
            tamperType: 'INVALID_SIGNATURE',
            message: `Chữ ký số ECDSA tại khối #${row.seq_no} không hợp lệ.`,
          };
        }
      }

      if (!blockIssue) {
        const livePayload = buildSourcePayload(row.record_type, row.record_id);
        if (!livePayload) {
          const isAuthorizedBatchDelete =
            row.record_type === 'TRACEABILITY_STEP' &&
            Boolean(row.batch_id) &&
            Boolean(
              db
                .prepare(
                  `SELECT 1 FROM audit_logs WHERE action = 'BATCH_DELETED' AND entity_id = ? LIMIT 1`,
                )
                .get(row.batch_id!),
            );
          if (!isAuthorizedBatchDelete) {
            blockIssue = {
              seqNo: row.seq_no,
              entryId: row.id,
              recordType: row.record_type,
              recordId: row.record_id,
              batchCode: row.batch_code,
              tamperType: 'SOURCE_DELETED',
              message: `Bản ghi gốc (${row.record_type}: ${row.record_id}) đã bị xóa khỏi CSDL sau khi niêm phong.`,
            };
          }
        } else {
          const liveHash = sha256Hex(canonicalJson(livePayload));
          if (liveHash !== row.payload_hash) {
            blockIssue = {
              seqNo: row.seq_no,
              entryId: row.id,
              recordType: row.record_type,
              recordId: row.record_id,
              batchCode: row.batch_code,
              tamperType: 'SOURCE_MODIFIED',
              message: `Phát hiện dữ liệu gốc (${row.record_type}: ${row.record_id}) bị sửa đổi trái phép ngoài hệ thống!`,
            };
          }
        }
      }

      expectedPrevHash = row.entry_hash;

      if (blockIssue) {
        issues.push(blockIssue);
      } else {
        verifiedCount += 1;
      }

      const matchesSchool =
        !filters?.schoolId ||
        filters.schoolId === 'ALL' ||
        row.school_id === filters.schoolId;
      const matchesBatch =
        !filters?.batchCode ||
        !filters.batchCode.trim() ||
        (row.batch_code ?? '')
          .toUpperCase()
          .includes(filters.batchCode.trim().toUpperCase());

      if (matchesSchool && matchesBatch) {
        let snapshot: Record<string, unknown> = {};
        try {
          snapshot = JSON.parse(row.payload_snapshot_json) as Record<string, unknown>;
        } catch {
          snapshot = {};
        }
        blocks.push({
          seqNo: row.seq_no,
          id: row.id,
          recordType: row.record_type,
          recordId: row.record_id,
          schoolId: row.school_id,
          batchId: row.batch_id,
          batchCode: row.batch_code,
          payloadSnapshot: snapshot,
          payloadHash: row.payload_hash,
          prevHash: row.prev_hash,
          entryHash: row.entry_hash,
          signatureB64: row.signature_b64,
          keyId: row.key_id,
          actorName: row.actor_name,
          createdAt: row.created_at,
          status: blockIssue ? 'TAMPERED' : 'VERIFIED',
          tamperReason: blockIssue?.message,
        });
      }
    }

    return {
      intact: issues.length === 0,
      totalBlocks: rows.length,
      verifiedBlocks: verifiedCount,
      tamperedBlocks: issues.length,
      keyId: key.keyId,
      algorithm: key.algorithm,
      publicKeyFingerprint: key.publicKeyFingerprint,
      verifiedAt: new Date().toISOString(),
      issues,
      blocks: blocks.reverse(),
    };
  },

  listLedgerEntries(filters?: {
    schoolId?: string;
    batchCode?: string;
    limit?: number;
  }): LedgerEntryDto[] {
    const verification = this.verifyIntegrityChain({
      schoolId: filters?.schoolId,
      batchCode: filters?.batchCode,
    });
    const limit = Math.min(200, Math.max(1, filters?.limit ?? 80));
    return verification.blocks.slice(0, limit);
  },

  getBatchLedgerProof(batchId: string): BatchLedgerProofDto {
    seedInitialLedgerIfEmpty();
    const key = ensureSigningKey();
    const verification = this.verifyIntegrityChain();
    const batchBlocks = verification.blocks.filter((b) => b.batchId === batchId);
    const batchIssues = verification.issues.filter((i) =>
      batchBlocks.some((b) => b.seqNo === i.seqNo),
    );
    return {
      intact: batchIssues.length === 0,
      blockCount: batchBlocks.length,
      latestHash: batchBlocks[0]?.entryHash ?? null,
      keyId: key.keyId,
      publicKeyFingerprint: key.publicKeyFingerprint,
      algorithm: key.algorithm,
      verifiedAt: verification.verifiedAt,
    };
  },
};
