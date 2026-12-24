import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR } from '../db/connection.js';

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

export interface SavedUploadResult {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedTextSnippet: string;
}

export function saveBase64Upload(input: {
  fileName: string;
  mimeType?: string;
  base64Data: string;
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

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const storedName = `${crypto.randomUUID()}${spec.ext}`;
  const fullPath = path.join(UPLOADS_DIR, storedName);
  fs.writeFileSync(fullPath, buffer);

  // Extract printable text tokens (e.g. embedded PDF text or XMP/EXIF strings) for OCR assist
  const printableMatches = buffer
    .toString('latin1')
    .match(/[A-Za-z0-9:/._-]{4,40}/g);
  const extractedTextSnippet = printableMatches
    ? printableMatches.slice(0, 60).join(' ')
    : '';

  return {
    url: `/uploads/${storedName}`,
    fileName: path.basename(input.fileName).slice(0, 120),
    mimeType: detectedMime,
    sizeBytes: buffer.length,
    extractedTextSnippet,
  };
}
