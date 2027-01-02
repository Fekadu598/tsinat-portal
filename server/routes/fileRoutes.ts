import crypto from 'crypto';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../middleware.ts';
import { attachOptionalAuth, requireAuth } from '../middleware.ts';
import { isSupervisorRole } from '../security.ts';
import {
  deletePortalFile,
  ensureStoreReady,
  getPortalFileBuffer,
  getPortalFileStorageMeta,
  mutateDatabase,
  savePortalFile,
} from '../store.ts';
import type { UploadedFileMeta } from '../types.ts';

function sectorToCommittee(sectorId?: string): string | undefined {
  if (sectorId === 'politics') return 'politics_news';
  if (sectorId === 'organization') return 'organization_news';
  if (sectorId === 'finance') return 'finance_news';
  return undefined;
}

export const fileRoutes = Router();

const PDF_MIME = 'application/pdf';
const DOC_MIME = 'application/msword';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLS_MIME = 'application/vnd.ms-excel';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PPT_MIME = 'application/vnd.ms-powerpoint';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

// Canonical extension -> MIME map. Stored MIME types are always derived from this
// validated map (never left as application/octet-stream for known document types).
const ALLOWED_EXTENSIONS: Record<string, string> = {
  '.pdf': PDF_MIME,
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
  '.doc': DOC_MIME,
  '.docx': DOCX_MIME,
  '.xls': XLS_MIME,
  '.xlsx': XLSX_MIME,
  '.ppt': PPT_MIME,
  '.pptx': PPTX_MIME,
  '.csv': 'text/csv',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const MIME_TO_EXT: Record<string, string> = {
  [PDF_MIME]: '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'text/plain': '.txt',
  'text/csv': '.csv',
  [DOC_MIME]: '.doc',
  [DOCX_MIME]: '.docx',
  [XLS_MIME]: '.xls',
  [XLSX_MIME]: '.xlsx',
  [PPT_MIME]: '.ppt',
  [PPTX_MIME]: '.pptx',
  'application/zip': '.zip',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const INLINE_SAFE_MIMES = new Set([
  PDF_MIME,
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'video/mp4',
  'video/webm',
]);

const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

function getExtension(name: string): string {
  return (String(name || '').match(/\.[A-Za-z0-9]{1,12}$/)?.[0] || '').toLowerCase();
}

function safeDecodeHeader(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    // Malformed percent-encoding must not crash into a 500.
    return raw;
  }
}

function sanitizeOriginalName(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[\\/]/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/["'`]/g, '')
    .trim()
    .slice(0, 120);
  return cleaned || 'upload';
}

function isPlainTextBuffer(buffer: Buffer): boolean {
  if (!buffer.length) return false;
  if (detectMimeFromBuffer(buffer)) return false;
  const head = buffer.subarray(0, Math.min(buffer.length, 8192));
  if (head.includes(0)) return false;
  // Reject Windows PE / ELF executable headers disguised as text.
  if (head[0] === 0x4d && head[1] === 0x5a) return false; // MZ
  if (head[0] === 0x7f && head.toString('ascii', 1, 4) === 'ELF') return false;
  return true;
}

function detectMimeFromBuffer(buffer: Buffer): string | null {
  if (buffer.length >= 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) return PDF_MIME;
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buffer.toString('ascii', 8, 12);
    if (['isom','iso2','mp41','mp42','M4V ','avc1','qt  '].includes(brand)) return 'video/mp4';
  }
  if (buffer.length >= 4 && buffer[0] === 0x1A && buffer[1] === 0x45 && buffer[2] === 0xDF && buffer[3] === 0xA3) return 'video/webm';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(OLE2_MAGIC)) return 'application/x-ole2';
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06) ||
      (buffer[2] === 0x07 && buffer[3] === 0x08))
  ) {
    return 'application/zip';
  }
  if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '{\\rtf') return 'text/rtf';
  return null;
}

function validateBufferForMime(buffer: Buffer, mime: string, ext: string): boolean {
  const sniffed = detectMimeFromBuffer(buffer);
  switch (mime) {
    case PDF_MIME:
    case 'image/png':
    case 'image/jpeg':
    case 'image/webp':
    case 'video/mp4':
    case 'video/webm':
      return sniffed === mime;
    case DOC_MIME:
      return sniffed === 'application/x-ole2' || sniffed === 'text/rtf';
    case XLS_MIME:
    case PPT_MIME:
      return sniffed === 'application/x-ole2';
    case DOCX_MIME:
    case XLSX_MIME:
    case PPTX_MIME:
      // Must be a real non-empty ZIP/OOXML archive (never PDF/OLE2/HTML mislabeled).
      return (
        sniffed === 'application/zip' &&
        !(buffer[2] === 0x05 && buffer[3] === 0x06) &&
        buffer.includes('[Content_Types].xml')
      );
    case 'application/zip':
      return sniffed === 'application/zip';
    case 'text/plain':
      return isPlainTextBuffer(buffer);
    case 'text/csv':
      return isPlainTextBuffer(buffer);
    default:
      void ext;
      return false;
  }
}

// Heal legacy rows stored with generic octet-stream (or missing MIME) using the
// file extension and verified magic bytes — without mutating stored DB rows.
function resolveEffectiveMime(storedMime: unknown, originalName: string, buffer: Buffer): string {
  const cleanStored = String(storedMime || '').split(';')[0].trim().toLowerCase();
  const extMime = ALLOWED_EXTENSIONS[getExtension(originalName)];
  if (cleanStored && cleanStored !== 'application/octet-stream') {
    if (extMime && cleanStored !== extMime) {
      // Prefer the real stored inline-safe MIME when consistent, otherwise trust
      // verified file signature / extension pairing.
      const sniffed = detectMimeFromBuffer(buffer);
      if (sniffed === cleanStored || (cleanStored === 'text/plain' && !sniffed)) return cleanStored;
      if (extMime) return extMime;
      return cleanStored;
    }
    return cleanStored;
  }
  if (extMime) return extMime;
  const sniffed = detectMimeFromBuffer(buffer);
  if (sniffed === 'application/x-ole2') return DOC_MIME;
  if (sniffed === 'application/zip') return DOCX_MIME;
  if (sniffed && INLINE_SAFE_MIMES.has(sniffed)) return sniffed;
  return 'application/octet-stream';
}

function formatContentType(mimeType: string): string {
  if (mimeType === 'text/plain' || mimeType === 'text/csv') {
    return `${mimeType}; charset=utf-8`;
  }
  return mimeType;
}

function buildContentDisposition(disposition: 'inline' | 'attachment', safeName: string): string {
  const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(safeName).replace(/[!'()*]/g, (ch) =>
    `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encoded}`;
}

async function persistUploadedBuffer(
  buffer: Buffer,
  originalNameRaw: string,
  res: any,
  uploadedById: string
): Promise<void> {
  const originalName = sanitizeOriginalName(originalNameRaw);
  const ext = getExtension(originalName);
  const allowedMime = ALLOWED_EXTENSIONS[ext];
  if (!allowedMime) {
    res.status(400).json({ error: 'Unsupported file type. Allowed: PDF, images, text, Word/Excel/PowerPoint, CSV, ZIP, MP4/WEBM.' });
    return;
  }
  if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
    res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
    return;
  }
  if (!validateBufferForMime(buffer, allowedMime, ext)) {
    res.status(400).json({ error: 'File content does not match declared type.' });
    return;
  }

  const mimeType = allowedMime;
  const fileId = `file_${crypto.randomUUID()}`;
  const storedName = `${fileId}${ext}`;
  let insertedBlob = false;
  try {
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const meta: UploadedFileMeta = {
      id: fileId,
      originalName,
      storedName,
      mimeType,
      sizeBytes: buffer.length,
      uploadedById,
      uploadedAt: new Date().toISOString(),
    };
    insertedBlob = await savePortalFile(meta, buffer);
    try {
      await mutateDatabase((db) => {
        if (!Array.isArray(db.files)) db.files = [];
        if (!db.files.some((f) => f.id === fileId)) db.files.push(meta);
      });
    } catch (dbErr) {
      // Roll back only a blob we just inserted — never touch pre-existing storage rows.
      if (insertedBlob) {
        await deletePortalFile(fileId, storedName).catch(() => undefined);
      }
      throw dbErr;
    }

    res.status(201).json({
      id: fileId,
      url: `/api/files/${fileId}`,
      fileName: originalName,
      mimeType,
      sizeBytes: buffer.length,
      sha256,
    });
  } catch (err) {
    console.error('file upload failed', err);
    res.status(500).json({ error: 'Failed to upload file.' });
  }
}

fileRoutes.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  // Raw binary uploads (used by both family minutes and document uploaders).
  if (Buffer.isBuffer(req.body)) {
    const originalName = safeDecodeHeader(String(req.header('x-upload-file-name') || 'upload').slice(0, 500));
    await persistUploadedBuffer(req.body as Buffer, originalName, res, req.account!.id);
    return;
  }

  const body = (req.body ?? {}) as {
    fileName?: unknown;
    mimeType?: unknown;
    base64Data?: unknown;
  };

  const originalName =
    typeof body.fileName === 'string' && body.fileName.trim()
      ? sanitizeOriginalName(body.fileName)
      : 'document.pdf';
  const rawMime =
    typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  let rawBase64 =
    typeof body.base64Data === 'string' ? body.base64Data.trim() : '';

  let declaredMime = rawMime;
  if (rawBase64.startsWith('data:')) {
    const match = /^data:([^;,]+);base64,(.*)$/s.exec(rawBase64);
    if (!match) {
      res.status(400).json({ error: 'Invalid file data.' });
      return;
    }
    declaredMime = match[1].toLowerCase();
    rawBase64 = match[2];
  }

  // Strict whitelist of allowed MIME types — HTML/SVG/JS never pass. Binary
  // octet-stream base64 is permitted only with a whitelisted filename extension.
  const octetExt = declaredMime === 'application/octet-stream' ? getExtension(originalName) : '';
  if (!MIME_TO_EXT[declaredMime] && !ALLOWED_EXTENSIONS[octetExt]) {
    res.status(400).json({ error: 'Unsupported file type. Allowed: PDF, Office documents, PNG/JPEG/WEBP, MP4/WEBM, TXT, CSV.' });
    return;
  }

  if (
    !rawBase64 ||
    rawBase64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(rawBase64)
  ) {
    res.status(400).json({ error: 'Invalid base64 file data.' });
    return;
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(rawBase64, 'base64');
  } catch {
    res.status(400).json({ error: 'Could not decode file.' });
    return;
  }

  const ext = octetExt && !MIME_TO_EXT[declaredMime] ? octetExt : MIME_TO_EXT[declaredMime];
  const canonicalMime = ALLOWED_EXTENSIONS[ext] || declaredMime;
  if (!validateBufferForMime(buffer, canonicalMime, ext)) {
    res.status(400).json({ error: 'File content does not match declared type.' });
    return;
  }

  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
    return;
  }

  const fileId = `file_${crypto.randomUUID()}`;
  const storedName = `${fileId}${ext}`;
  let insertedBlob = false;
  try {
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const meta: UploadedFileMeta = {
      id: fileId,
      originalName,
      storedName,
      mimeType: canonicalMime,
      sizeBytes: buffer.length,
      uploadedById: req.account!.id,
      uploadedAt: new Date().toISOString(),
    };

    insertedBlob = await savePortalFile(meta, buffer);
    try {
      await mutateDatabase((db) => {
        if (!Array.isArray(db.files)) db.files = [];
        if (!db.files.some((f) => f.id === fileId)) db.files.push(meta);
      });
    } catch (dbErr) {
      if (insertedBlob) {
        await deletePortalFile(fileId, storedName).catch(() => undefined);
      }
      throw dbErr;
    }

    res.status(201).json({
      id: fileId,
      url: `/api/files/${fileId}`,
      fileName: originalName,
      mimeType: canonicalMime,
      sizeBytes: buffer.length,
      sha256,
    });
  } catch (err) {
    console.error('file upload failed', err);
    res.status(500).json({ error: 'Failed to upload file.' });
  }
});

fileRoutes.get('/:id', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const fileId = String(req.params.id || '');
    // Strict ID shape guard: reject path traversal, encoded slashes and NUL bytes
    // before touching the database (keeps default JSON security headers on errors).
    if (!/^file_[A-Za-z0-9-]{1,120}$/.test(fileId)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const db = await ensureStoreReady();
    let meta = db.files.find((f) => f.id === fileId);
    if (!meta) {
      const storageMeta = await getPortalFileStorageMeta(fileId);
      if (storageMeta) meta = storageMeta;
    }
    if (!meta) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const fileUrl = `/api/files/${fileId}`;
    const isReferencedByPublic =
      db.documents.some((d) => d.fileUrl === fileUrl && d.status === 'APPROVED' && d.isPublic === true) ||
      db.newsPosts.some((p) => p.imageUrl === fileUrl && p.publishedToPublic === true);

    if (!isReferencedByPublic) {
      const acc = req.account;
      if (!acc) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      if (!isSupervisorRole(acc)) {
        // Explicit positive allow-list: a file is downloadable only when one of
        // its references grants this account access.
        const matchingDocs = db.documents.filter((d) => d.fileUrl === fileUrl);
        const matchingNews = db.newsPosts.filter((p) => p.imageUrl === fileUrl);
        const matchingMinutes = (db.familyMeetingMinutes || []).filter(
          (m: any) => m.fileUrl === fileUrl
        );
        const matchingExperience = db.experienceMedia.filter(
          (m) => m.url === fileUrl
        );
        const isOwnAvatar = db.accounts.some(
          (a) => a.avatarUrl === fileUrl && a.id === acc.id
        );

        const allowed =
          meta.uploadedById === acc.id ||
          isOwnAvatar ||
          matchingDocs.some((d) => {
            if (d.scope === 'SECTOR' && acc.role === 'COORDINATOR') {
              return d.sectorId === acc.sectorId;
            }
            if (d.scope === 'COMMITTEE') {
              return (
                (acc.role === 'NEWS_COMMITTEE_MEMBER' &&
                  d.committeeId === acc.committeeId) ||
                (acc.role === 'COORDINATOR' &&
                  sectorToCommittee(acc.sectorId) === d.committeeId)
              );
            }
            if (d.scope === 'FAMILY' && acc.role === 'FAMILY_CHAIR') {
              return d.familyId === acc.familyId;
            }
            return false;
          }) ||
          matchingNews.some(
            (p) =>
              p.publishedToPublic ||
              (acc.role === 'NEWS_COMMITTEE_MEMBER' &&
                p.committeeId === acc.committeeId) ||
              (acc.role === 'COORDINATOR' &&
                sectorToCommittee(acc.sectorId) === p.committeeId)
          ) ||
          matchingMinutes.some(
            (m: any) =>
              (acc.role === 'COORDINATOR' && acc.sectorId === 'politics') ||
              (acc.role === 'FAMILY_CHAIR' && m.familyId === acc.familyId)
          ) ||
          (acc.role !== 'NEWS_COMMITTEE_MEMBER' &&
            matchingExperience.length > 0);

        if (!allowed) {
          res.status(403).json({ error: 'Access denied.' });
          return;
        }
      }
    }

    const buffer = await getPortalFileBuffer(fileId);
    if (!buffer) {
      res.status(404).json({ error: 'File content not found.' });
      return;
    }

    const mimeType = resolveEffectiveMime(meta.mimeType, String(meta.originalName || ''), buffer);
    const safeName = sanitizeOriginalName(String(meta.originalName || 'download'));
    const forceDownload = req.query.download === '1';
    const inlineAllowed = !forceDownload && INLINE_SAFE_MIMES.has(mimeType);
    const disposition: 'inline' | 'attachment' = inlineAllowed ? 'inline' : 'attachment';
    const contentTypeHeader = formatContentType(mimeType);
    // Tokenized URLs must never be cached (token leaks into browser/proxy caches).
    const cacheControl =
      typeof req.query.token === 'string'
        ? 'private, no-store'
        : 'private, max-age=300, must-revalidate';
    // File bytes for a given file id are immutable (ON CONFLICT DO NOTHING).
    const etag = `"${crypto.createHash('sha256').update(`${fileId}:${buffer.length}`).digest('hex').slice(0, 32)}"`;

    res.setHeader('Content-Type', contentTypeHeader);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', buildContentDisposition(disposition, safeName));
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('ETag', etag);

    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    if (!rangeHeader) {
      const ifNoneMatch = req.headers['if-none-match'];
      if (typeof ifNoneMatch === 'string') {
        const tags = ifNoneMatch.split(',').map((t) => t.trim().replace(/^W\//, ''));
        if (tags.includes(etag)) {
          res.status(304).end();
          return;
        }
      }
    }

    // Only inline-safe whitelisted binary types (PDF, images, plain text, video)
    // may be framed by our own portal origin. Never applies to JSON/error responses,
    // and Office downloads stay attachment + default DENY headers.
    if (inlineAllowed) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }

    // Byte-range support (including suffix ranges) for iOS Safari / Android PDF viewers.
    if (rangeHeader) {
      const rangeMatch = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
      if (rangeMatch && (rangeMatch[1] || rangeMatch[2])) {
        const total = buffer.length;
        let start = 0;
        let end = total - 1;
        if (!rangeMatch[1]) {
          const suffixLength = Number(rangeMatch[2]);
          if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
            res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
            return;
          }
          start = Math.max(0, total - suffixLength);
          end = total - 1;
        } else {
          start = Number(rangeMatch[1]);
          end = rangeMatch[2] ? Math.min(Number(rangeMatch[2]), total - 1) : total - 1;
        }
        if (
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) ||
          start > end ||
          start >= total
        ) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
          return;
        }
        const chunk = buffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.end(req.method === 'HEAD' ? undefined : chunk);
        return;
      }
    }

    res.setHeader('Content-Length', String(buffer.length));
    res.end(req.method === 'HEAD' ? undefined : buffer);
  } catch (err) {
    console.error('file fetch failed', err);
    res.status(500).json({ error: 'Failed to fetch file.' });
  }
});
