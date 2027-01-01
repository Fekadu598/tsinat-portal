import crypto from 'crypto';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../middleware.ts';
import { attachOptionalAuth, requireAuth } from '../middleware.ts';
import { isSupervisorRole } from '../security.ts';
import { deletePortalFile, ensureStoreReady, getPortalFileBuffer, mutateDatabase, savePortalFile } from '../store.ts';
import type { UploadedFileMeta } from '../types.ts';

function sectorToCommittee(sectorId?: string): string | undefined {
  if (sectorId === 'politics') return 'politics_news';
  if (sectorId === 'organization') return 'organization_news';
  if (sectorId === 'finance') return 'finance_news';
  return undefined;
}

export const fileRoutes = Router();

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'text/plain': '.txt',
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

// Raw family document uploads (familyUpload=1) accept office/document formats
// beyond the inline-safe media whitelist, but never arbitrary executable or
// browser-renderable types (HTML, SVG, JS, PHP, etc.).
const ALLOWED_FAMILY_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const INLINE_SAFE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'video/mp4',
  'video/webm',
]);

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

function detectMimeFromBuffer(buffer: Buffer): string | null {
  if (buffer.length >= 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) return 'application/pdf';
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buffer.toString('ascii', 8, 12);
    if (['isom','iso2','mp41','mp42','M4V ','avc1','qt  '].includes(brand)) return 'video/mp4';
  }
  if (buffer.length >= 4 && buffer[0] === 0x1A && buffer[1] === 0x45 && buffer[2] === 0xDF && buffer[3] === 0xA3) return 'video/webm';
  return null;
}

fileRoutes.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const isFamilyUpload = req.query.familyUpload === '1';
  if (isFamilyUpload && Buffer.isBuffer(req.body)) {
    const originalName = sanitizeOriginalName(
      safeDecodeHeader(String(req.header('x-upload-file-name') || 'upload').slice(0, 500))
    );
    const buffer = req.body as Buffer;
    if (!buffer.length) return res.status(400).json({ error: 'Empty file.' });
    if (buffer.length > MAX_FILE_BYTES) {
      return res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
    }
    const ext = (originalName.match(/\.[A-Za-z0-9]{1,12}$/)?.[0] || '').toLowerCase();
    const allowedMime = ALLOWED_FAMILY_EXTENSIONS[ext];
    if (!allowedMime) {
      return res.status(400).json({ error: 'Unsupported file type. Allowed: PDF, images, text, Office documents, CSV, ZIP, MP4/WEBM.' });
    }
    const sniffed = detectMimeFromBuffer(buffer);
    if (INLINE_SAFE_MIMES.has(allowedMime) && sniffed !== allowedMime && allowedMime !== 'text/plain') {
      return res.status(400).json({ error: 'File content does not match declared type.' });
    }
    if (allowedMime === 'text/plain' && sniffed && sniffed !== 'text/plain') {
      return res.status(400).json({ error: 'File content does not match declared type.' });
    }
    // Derive the stored MIME from the validated extension/magic bytes, never from
    // the client's X-Upload-Mime-Type header.
    const mimeType = sniffed ?? (INLINE_SAFE_MIMES.has(allowedMime) ? allowedMime : 'application/octet-stream');
    const fileId = `file_${crypto.randomUUID()}`;
    const storedName = `${fileId}${ext}`;
    try {
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const meta: UploadedFileMeta = { id: fileId, originalName, storedName, mimeType, sizeBytes: buffer.length, uploadedById: req.account!.id, uploadedAt: new Date().toISOString() };
      await savePortalFile(meta, buffer);
      await mutateDatabase((db) => { db.files.push(meta); });
      return res.status(201).json({ id: fileId, url: `/api/files/${fileId}`, fileName: originalName, mimeType, sizeBytes: buffer.length, sha256 });
    } catch (err) {
      console.error('family file upload failed', err);
      return res.status(500).json({ error: 'Failed to upload file.' });
    }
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

  let detectedMime = rawMime;
  if (rawBase64.startsWith('data:')) {
    const match = /^data:([^;,]+);base64,(.*)$/s.exec(rawBase64);
    if (!match) {
      res.status(400).json({ error: 'Invalid file data.' });
      return;
    }
    detectedMime = match[1].toLowerCase();
    rawBase64 = match[2];
  }

  // Allow all PDF documents (detected via buffer signature), plus the whitelist types
  let buffer: Buffer;
  try {
    buffer = Buffer.from(rawBase64, 'base64');
  } catch {
    res.status(400).json({ error: 'Could not decode file.' });
    return;
  }
  const isPdf = detectedMime === 'application/pdf' || detectMimeFromBuffer(buffer) === 'application/pdf';
  const ext = isPdf ? '.pdf' : ALLOWED_MIME_EXTENSIONS[detectedMime];
  if (!ext) {
    res.status(400).json({ error: 'Unsupported file type. Allowed: PDF, PNG/JPEG/WEBP, MP4/WEBM, TXT.' });
    return;
  }

  const sniffed = detectMimeFromBuffer(buffer);
  if (detectedMime !== 'text/plain') {
    if (!sniffed || sniffed !== detectedMime) {
      res.status(400).json({ error: 'File content does not match declared type.' });
      return;
    }
  }

  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
    return;
  }

  const fileId = `file_${crypto.randomUUID()}`;
  const storedName = `${fileId}${ext}`;

  try {
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const meta: UploadedFileMeta = {
      id: fileId,
      originalName,
      storedName,
      mimeType: detectedMime,
      sizeBytes: buffer.length,
      uploadedById: req.account!.id,
      uploadedAt: new Date().toISOString(),
    };

    await savePortalFile(meta, buffer);
    try {
      await mutateDatabase((db) => {
        db.files.push(meta);
      });
    } catch (dbErr) {
      await deletePortalFile(fileId, storedName).catch(() => undefined);
      throw dbErr;
    }

    res.status(201).json({
      id: fileId,
      url: `/api/files/${fileId}`,
      fileName: originalName,
      mimeType: detectedMime,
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
    const fileId = String(req.params.id || '').trim();
    const db = await ensureStoreReady();
    const meta = db.files.find((f) => f.id === fileId);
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
        // its references grants this account access. No fall-through based on
        // "some other reference existed" (which could leak private files).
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

    const mimeType = meta.mimeType || 'application/octet-stream';
    const safeName = sanitizeOriginalName(String(meta.originalName || 'download'));
    const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    const disposition = INLINE_SAFE_MIMES.has(mimeType) ? 'inline' : 'attachment';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
    );
    // Tokenized URLs must never be cached (token leaks into browser/proxy caches).
    res.setHeader(
      'Cache-Control',
      typeof req.query.token === 'string'
        ? 'private, no-store'
        : 'private, max-age=120, must-revalidate'
    );

    // Byte-range support is required by iOS Safari / Android Chrome / Adobe mobile PDF viewers.
    const rangeHeader = req.headers.range;
    const rangeMatch = typeof rangeHeader === 'string' ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;
    if (rangeMatch) {
      const total = buffer.length;
      const start = rangeMatch[1] ? Number(rangeMatch[1]) : 0;
      const requestedEnd = rangeMatch[2] ? Number(rangeMatch[2]) : total - 1;
      const end = Math.min(requestedEnd, total - 1);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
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

    res.setHeader('Content-Length', String(buffer.length));
    res.end(req.method === 'HEAD' ? undefined : buffer);
  } catch (err) {
    console.error('file fetch failed', err);
    res.status(500).json({ error: 'Failed to fetch file.' });
  }
});

