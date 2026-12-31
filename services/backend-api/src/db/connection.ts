import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const DATABASE_DIR = path.resolve(currentDir, '../../../../database');
export const UPLOADS_DIR = path.join(DATABASE_DIR, 'uploads');
export const PUBLIC_UPLOADS_DIR = path.join(UPLOADS_DIR, 'public');
export const PRIVATE_UPLOADS_DIR = path.join(UPLOADS_DIR, 'private');
export const DEFAULT_DB_FILE = path.resolve(
  DATABASE_DIR,
  process.env.DB_FILE_NAME ?? 'fo.sqlite',
);
export const SCHEMA_SQL_PATH = path.join(DATABASE_DIR, 'schema.sql');
export const SEED_SQL_PATH = path.join(DATABASE_DIR, 'seed.sql');

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  if (process.env.DB_PATH) {
    return path.resolve(process.cwd(), process.env.DB_PATH);
  }
  return DEFAULT_DB_FILE;
}

function hasColumn(db: DatabaseSync, tableName: string, columnName: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as unknown as Array<{
    name: string;
  }>;
  return cols.some((c) => c.name === columnName);
}

function ensureColumn(
  db: DatabaseSync,
  tableName: string,
  columnName: string,
  definitionSql: string,
): void {
  if (!hasColumn(db, tableName, columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql};`);
  }
}

function runMigrations(db: DatabaseSync): void {
  const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf-8');
  db.exec(schemaSql);

  // Drop deprecated demo_password_hint column if upgrading an older database
  if (hasColumn(db, 'users', 'demo_password_hint')) {
    try {
      db.exec('ALTER TABLE users DROP COLUMN demo_password_hint;');
    } catch {
      // Ignore if referenced by legacy view/trigger
    }
  }

  ensureColumn(db, 'users', 'session_version', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'schools', 'lat', 'REAL DEFAULT 21.0285');
  ensureColumn(db, 'schools', 'lng', 'REAL DEFAULT 105.8542');
  ensureColumn(db, 'suppliers', 'lat', 'REAL DEFAULT 21.0800');
  ensureColumn(db, 'suppliers', 'lng', 'REAL DEFAULT 105.8000');
  ensureColumn(db, 'suppliers', 'certifications_detail_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'food_batches', 'remaining_quantity', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'food_batches', 'accepted_quantity', 'REAL');
  ensureColumn(db, 'food_batches', 'rejected_quantity', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'food_batches', 'rejection_reason', 'TEXT');
  ensureColumn(db, 'food_batches', 'is_recalled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'food_batches', 'recall_reason', 'TEXT');
  ensureColumn(db, 'food_batches', 'attachment_url', 'TEXT');
  ensureColumn(db, 'order_items', 'delivered_quantity', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'order_items', 'rejected_quantity', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'order_items', 'discrepancy_note', 'TEXT');
  ensureColumn(db, 'traceability_steps', 'attachment_url', 'TEXT');
  ensureColumn(db, 'daily_menus', 'dispatch_time', "TEXT NOT NULL DEFAULT '11:15'");
  ensureColumn(db, 'daily_menus', 'sample_cabinet_temp_c', 'REAL DEFAULT 3.8');
  ensureColumn(db, 'daily_menus', 'meal_photo_url', 'TEXT');
  ensureColumn(db, 'daily_menus', 'ai_meal_review_json', 'TEXT');
  ensureColumn(db, 'parent_feedbacks', 'parent_user_id', 'TEXT');
  ensureColumn(db, 'parent_feedbacks', 'reply_text', 'TEXT');
  ensureColumn(db, 'parent_feedbacks', 'replied_by', 'TEXT');
  ensureColumn(db, 'parent_feedbacks', 'replied_at', 'TEXT');

  // Initialize sequence counters safely from existing max codes across any year (LO-YYYY-xxxx, DH-YYYY-xxxx, TH-YYYY-xxxx)
  const batchMaxRow = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(SUBSTR(batch_code, 9) AS INTEGER)), 890) AS max_num
       FROM food_batches WHERE batch_code GLOB 'LO-[0-9][0-9][0-9][0-9]-*'`,
    )
    .get() as unknown as { max_num: number };
  const orderMaxRow = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(SUBSTR(order_code, 9) AS INTEGER)), 1203) AS max_num
       FROM purchase_orders WHERE order_code GLOB 'DH-[0-9][0-9][0-9][0-9]-*'`,
    )
    .get() as unknown as { max_num: number };
  const recallMaxRow = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(SUBSTR(recall_code, 9) AS INTEGER)), 0) AS max_num
       FROM batch_recalls WHERE recall_code GLOB 'TH-[0-9][0-9][0-9][0-9]-*'`,
    )
    .get() as unknown as { max_num: number };
  const auditMaxRow = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(SUBSTR(audit_code, 9) AS INTEGER)), 0) AS max_num
       FROM inspection_audits WHERE audit_code GLOB 'TT-[0-9][0-9][0-9][0-9]-*'`,
    )
    .get() as unknown as { max_num: number };
  const incidentMaxRow = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(SUBSTR(incident_code, 9) AS INTEGER)), 0) AS max_num
       FROM food_incidents WHERE incident_code GLOB 'SC-[0-9][0-9][0-9][0-9]-*'`,
    )
    .get() as unknown as { max_num: number };
  const tenderMaxRow = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(SUBSTR(tender_code, 9) AS INTEGER)), 0) AS max_num
       FROM procurement_tenders WHERE tender_code GLOB 'CG-[0-9][0-9][0-9][0-9]-*'`,
    )
    .get() as unknown as { max_num: number };

  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('batch_code', ?)
     ON CONFLICT(counter_key) DO UPDATE SET
       current_value = MAX(sequence_counters.current_value, excluded.current_value)`,
  ).run(batchMaxRow.max_num ?? 890);

  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('order_code', ?)
     ON CONFLICT(counter_key) DO UPDATE SET
       current_value = MAX(sequence_counters.current_value, excluded.current_value)`,
  ).run(orderMaxRow.max_num ?? 1203);

  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('recall_code', ?)
     ON CONFLICT(counter_key) DO UPDATE SET
       current_value = MAX(sequence_counters.current_value, excluded.current_value)`,
  ).run(recallMaxRow.max_num ?? 0);

  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('audit_code', ?)
     ON CONFLICT(counter_key) DO UPDATE SET
       current_value = MAX(sequence_counters.current_value, excluded.current_value)`,
  ).run(auditMaxRow.max_num ?? 0);

  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('incident_code', ?)
     ON CONFLICT(counter_key) DO UPDATE SET
       current_value = MAX(sequence_counters.current_value, excluded.current_value)`,
  ).run(incidentMaxRow.max_num ?? 0);

  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('tender_code', ?)
     ON CONFLICT(counter_key) DO UPDATE SET
       current_value = MAX(sequence_counters.current_value, excluded.current_value)`,
  ).run(tenderMaxRow.max_num ?? 0);

  // Sync new RBAC permissions onto existing roles if upgrading
  const roleExtras: ReadonlyArray<[string, readonly string[], readonly string[]]> = [
    ['SYSTEM_ADMIN', ['audit:read'], ['reports', 'governance', 'command-center', 'bi-analytics', 'procurement']],
    ['REGULATOR', ['report:export', 'audit:read'], ['inventory', 'meal-finance', 'governance', 'command-center', 'bi-analytics', 'procurement']],
    ['INSPECTOR', ['report:export', 'audit:read'], ['reports', 'governance', 'command-center', 'bi-analytics']],
    ['SCHOOL_ADMIN', ['feedback:reply', 'report:export'], ['inventory', 'reports', 'meal-finance', 'governance', 'command-center', 'bi-analytics', 'procurement']],
    ['KITCHEN_STAFF', ['feedback:reply'], ['meal-finance', 'command-center', 'bi-analytics']],
    ['SUPPLIER', [], ['procurement']],
  ];
  for (const [roleCode, addPerms, addSecs] of roleExtras) {
    const r = db
      .prepare(`SELECT permissions_json, allowed_sections_json FROM roles WHERE code = ?`)
      .get(roleCode) as unknown as
      | { permissions_json: string; allowed_sections_json: string }
      | undefined;
    if (!r) continue;
    try {
      const perms = new Set<string>(JSON.parse(r.permissions_json) as string[]);
      const secs = new Set<string>(JSON.parse(r.allowed_sections_json) as string[]);
      for (const p of addPerms) perms.add(p);
      for (const s of addSecs) secs.add(s);
      db.prepare(
        `UPDATE roles SET permissions_json = ?, allowed_sections_json = ? WHERE code = ?`,
      ).run(JSON.stringify([...perms]), JSON.stringify([...secs]), roleCode);
    } catch {
      // ignore malformed JSON
    }
  }
}

export function openDatabase(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_UPLOADS_DIR, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  runMigrations(db);

  dbInstance = db;
  return db;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function initSchema(): string {
  const dbPath = getDbPath();
  const db = openDatabase();
  runMigrations(db);
  return dbPath;
}

export function seedDatabase(): string {
  const dbPath = getDbPath();
  const db = openDatabase();
  const seedSql = fs.readFileSync(SEED_SQL_PATH, 'utf-8');
  db.exec(seedSql);
  return dbPath;
}

export function resetDatabase(): string {
  closeDatabase();
  const dbPath = getDbPath();
  for (const suffix of ['', '-wal', '-shm']) {
    const target = `${dbPath}${suffix}`;
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }
  return initSchema();
}
