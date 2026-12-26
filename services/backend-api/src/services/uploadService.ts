import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  openDatabase,
  PRIVATE_UPLOADS_DIR,
  PUBLIC_UPLOADS_DIR,
  UPLOADS_DIR,
} from '../db/connection.js';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_TYPES: Record<
  string,
  { ext: string; checkMagic: (buf: Buffer) => boolean }
> = {
  'image/jpeg': {
    ext: '.jpg',
    checkMagic: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  'image/png': {
    ext: '.png',
    checkMagic: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47,
  },
  'image/webp': {
    ext: '.webp',
    checkMagic: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  'application/pdf': {
    ext: '.pdf',
    checkMagic: (b) => b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-',
  },
};

export type UploadVisibility = 'PUBLIC' | 'PRIVATE';
export type UploadCategory = 'MEAL_PHOTO' | 'DOCUMENT' | 'DELIVERY_PROOF' | 'INSPECTION';

export interface SavedUploadResult {
  url: string;
  storedName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  visibility: UploadVisibility;
  category: UploadCategory;
  extractedTextSnippet: string;
}

export interface UploadedFileMetadata {
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  visibility: UploadVisibility;
  category: UploadCategory;
  uploadedByUserId: string | null;
  schoolId: string | null;
  supplierId: string | null;
  createdAt: string;
}

const SAFE_STORED_NAME_RE = /^[a-f0-9-]{8,64}\.(jpg|png|webp|pdf)$/i;

export function saveBase64Upload(input: {
  fileName: string;
  mimeType?: string;
  base64Data: string;
  visibility?: UploadVisibility;
  category?: UploadCategory;
  uploadedByUserId?: string | null;
  schoolId?: string | null;
  supplierId?: string | null;
}): SavedUploadResult {
  let rawBase64 = input.base64Data.trim();
  let detectedMime = input.mimeType?.trim().toLowerCase() ?? '';

  const dataUriMatch = rawBase64.match(/^data:([a-z0-9/+.-]+);base64,(.+)$/i);
  if (dataUriMatch) {
    detectedMime = dataUriMatch[1].toLowerCase();
    rawBase64 = dataUriMatch[2];
  }

  const spec = ALLOWED_TYPES[detectedMime];
  if (!spec) {
    throw new Error(
      'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc tài liệu PDF.',
    );
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Dữ liệu tệp tải lên trống hoặc không hợp lệ.');
  }
  if (buffer.length > MAX_BYTES) {
    throw new Error('Kích thước tệp vượt quá giới hạn 5 MB.');
  }
  if (!spec.checkMagic(buffer)) {
    throw new Error('Nội dung tệp không khớp với định dạng khai báo.');
  }

  const category: UploadCategory =
    input.category ??
    (detectedMime === 'application/pdf' ? 'DOCUMENT' : 'DOCUMENT');
  const visibility: UploadVisibility =
    input.visibility ?? (category === 'MEAL_PHOTO' ? 'PUBLIC' : 'PRIVATE');

  const targetDir = visibility === 'PUBLIC' ? PUBLIC_UPLOADS_DIR : PRIVATE_UPLOADS_DIR;
  fs.mkdirSync(targetDir, { recursive: true });

  const storedName = `${crypto.randomUUID()}${spec.ext}`;
  const fullPath = path.join(targetDir, storedName);
  fs.writeFileSync(fullPath, buffer);

  const safeOriginalName = path.basename(input.fileName).slice(0, 120);
  const db = openDatabase();
  db.prepare(
    `INSERT INTO uploaded_files (
      stored_name, original_name, mime_type, size_bytes, visibility, category,
      uploaded_by_user_id, school_id, supplier_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    storedName,
    safeOriginalName,
    detectedMime,
    buffer.length,
    visibility,
    category,
    input.uploadedByUserId ?? null,
    input.schoolId ?? null,
    input.supplierId ?? null,
    new Date().toISOString(),
  );

  // Extract printable text tokens (e.g. embedded PDF text or XMP/EXIF strings) for OCR assist
  const printableMatches = buffer
    .toString('latin1')
    .match(/[A-Za-z0-9:/._-]{4,40}/g);
  const extractedTextSnippet = printableMatches
    ? printableMatches.slice(0, 60).join(' ')
    : '';

  const url =
    visibility === 'PUBLIC'
      ? `/uploads/public/${storedName}`
      : `/uploads/private/${storedName}`;

  return {
    url,
    storedName,
    fileName: safeOriginalName,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
    visibility,
    category,
    extractedTextSnippet,
  };
}

export function getUploadedFileMetadata(storedName: string): UploadedFileMetadata | null {
  if (!SAFE_STORED_NAME_RE.test(storedName)) return null;
  const db = openDatabase();
  const row = db
    .prepare(
      `SELECT stored_name, original_name, mime_type, size_bytes, visibility, category,
              uploaded_by_user_id, school_id, supplier_id, created_at
       FROM uploaded_files
       WHERE stored_name = ?`,
    )
    .get(storedName) as unknown as
    | {
        stored_name: string;
        original_name: string;
        mime_type: string;
        size_bytes: number;
        visibility: UploadVisibility;
        category: UploadCategory;
        uploaded_by_user_id: string | null;
        school_id: string | null;
        supplier_id: string | null;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    storedName: row.stored_name,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    visibility: row.visibility,
    category: row.category,
    uploadedByUserId: row.uploaded_by_user_id,
    schoolId: row.school_id,
    supplierId: row.supplier_id,
    createdAt: row.created_at,
  };
}

export function resolvePrivateUploadPath(storedName: string): string | null {
  if (!SAFE_STORED_NAME_RE.test(storedName)) return null;
  const candidate = path.join(PRIVATE_UPLOADS_DIR, path.basename(storedName));
  if (fs.existsSync(candidate)) return candidate;
  // Backward compatibility for legacy files stored directly under UPLOADS_DIR
  const legacy = path.join(UPLOADS_DIR, path.basename(storedName));
  if (fs.existsSync(legacy)) return legacy;
  return null;
}
