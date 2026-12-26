import crypto from 'crypto';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../middleware.ts';
import { attachOptionalAuth, requireAuth } from '../middleware.ts';
import { isSupervisorRole } from '../security.ts';
import { ensureStoreReady, getPortalFileBuffer, mutateDatabase, savePortalFile } from '../store.ts';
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
    const originalName = decodeURIComponent(String(req.header('x-upload-file-name') || 'upload').slice(0, 500)).replace(/[\\/]/g, '_').slice(0, 120);
    const mimeType = String(req.header('x-upload-mime-type') || 'application/octet-stream').toLowerCase().slice(0, 120);
    const buffer = req.body as Buffer;
    if (!buffer.length) return res.status(400).json({ error: 'Empty file.' });
    const fileId = `file_${crypto.randomUUID()}`;
    const ext = originalName.match(/\.[A-Za-z0-9]{1,12}$/)?.[0] || '.bin';
    const storedName = `${fileId}${ext.toLowerCase()}`;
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
      ? String(body.fileName).trim().replace(/[\\/]/g, '_').slice(0, 120)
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
    await mutateDatabase((db) => {
      db.files.push(meta);
    });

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
        const matchingDocs = db.documents.filter((d) => d.fileUrl === fileUrl);
        if (matchingDocs.length > 0) {
          const docAllowed = matchingDocs.some((d) => {
            if (d.scope === 'SECTOR' && acc.role === 'COORDINATOR') return d.sectorId === acc.sectorId;
            if (d.scope === 'COMMITTEE') {
              return (acc.role === 'NEWS_COMMITTEE_MEMBER' && d.committeeId === acc.committeeId) ||
                (acc.role === 'COORDINATOR' && sectorToCommittee(acc.sectorId) === d.committeeId);
            }
            if (d.scope === 'FAMILY' && (acc.role === 'FAMILY_CHAIR' || acc.role === 'MEMBER')) return d.familyId === acc.familyId;
            return false;
          });
          if (!docAllowed) { res.status(403).json({ error: 'Access denied.' }); return; }
        }

        const matchingNews = db.newsPosts.filter((p) => p.imageUrl === fileUrl);
        const matchingMinutes = (db.familyMeetingMinutes || []).filter((m: any) => m.fileUrl === fileUrl);
        if (matchingDocs.length === 0 && matchingNews.length === 0 && matchingMinutes.length > 0) {
          const minuteAllowed = matchingMinutes.some((m: any) => {
            if (isSupervisorRole(acc)) return true;
            if (acc.role === 'COORDINATOR' && acc.sectorId === 'politics') return true;
            if (acc.role === 'FAMILY_CHAIR' || acc.role === 'MEMBER') return m.familyId === acc.familyId;
            return false;
          });
          if (!minuteAllowed) { res.status(403).json({ error: 'Access denied.' }); return; }
        }
        if (matchingDocs.length === 0 && matchingMinutes.length === 0 && matchingNews.length > 0) {
          const newsAllowed = matchingNews.some((p) =>
            p.publishedToPublic ||
            (acc.role === 'NEWS_COMMITTEE_MEMBER' && p.committeeId === acc.committeeId) ||
            (acc.role === 'COORDINATOR' && sectorToCommittee(acc.sectorId) === p.committeeId)
          );
          if (!newsAllowed) { res.status(403).json({ error: 'Access denied.' }); return; }
        }

        const matchingExperience = db.experienceMedia.filter((m) => m.url === fileUrl);
        if (matchingDocs.length === 0 && matchingNews.length === 0 && matchingExperience.length > 0 && acc.role === 'NEWS_COMMITTEE_MEMBER') {
          res.status(403).json({ error: 'Access denied.' });
          return;
        }

        const isAvatar = db.accounts.some((a) => a.avatarUrl === fileUrl);
        if (matchingDocs.length === 0 && matchingNews.length === 0 && matchingMinutes.length === 0 && matchingExperience.length === 0 && !isAvatar && meta.uploadedById !== acc.id) {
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
    const asciiName = meta.originalName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(meta.originalName)}`
    );
    // Short private cache: fast repeat opens without serving stale content after deletes/edits.
    res.setHeader('Cache-Control', 'private, max-age=120, must-revalidate');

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
