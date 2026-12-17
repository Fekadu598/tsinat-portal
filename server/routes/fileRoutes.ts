import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { UPLOADS_DIR } from '../config.ts';
import type { AuthenticatedRequest } from '../middleware.ts';
import { attachOptionalAuth, requireAuth } from '../middleware.ts';
import { isSupervisorRole } from '../security.ts';
import { loadDatabase, mutateDatabase, resolveSafeUploadPath } from '../store.ts';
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
  const body = (req.body ?? {}) as {
    fileName?: unknown;
    mimeType?: unknown;
    base64Data?: unknown;
  };

  const originalName =
    typeof body.fileName === 'string' && body.fileName.trim()
      ? path.basename(body.fileName.trim()).slice(0, 120)
      : 'document.pdf';
  const rawMime =
    typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  let rawBase64 =
    typeof body.base64Data === 'string' ? body.base64Data.trim() : '';

  let detectedMime = rawMime;
  if (rawBase64.startsWith('data:')) {
    const match = /^data:([^;,]+);base64,(.*)$/s.exec(rawBase64);
    if (!match) {
      res.status(400).json({ error: 'የተላከው ፋይል ቅርጸት ትክክል አይደለም።' });
      return;
    }
    detectedMime = match[1].toLowerCase();
    rawBase64 = match[2];
  }

  const ext = ALLOWED_MIME_EXTENSIONS[detectedMime];
  if (!ext) {
    res.status(400).json({
      error: 'የሚፈቀዱት የፋይል ዓይነቶች PDF፣ PNG/JPEG/WEBP ምስል ወይም MP4/WEBM ቪዲዮ ናቸው።',
    });
    return;
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(rawBase64, 'base64');
  } catch {
    res.status(400).json({ error: 'ፋይሉን ማንበብ አልተቻለም።' });
    return;
  }

  const sniffed = detectMimeFromBuffer(buffer);
  if (detectedMime !== 'text/plain') {
    if (!sniffed || sniffed !== detectedMime) {
      res.status(400).json({ error: 'የፋይሉ ይዘት ከተገለጸው ዓይነት ጋር አይዛመድም።' });
      return;
    }
  }

  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    res.status(400).json({
      error: 'የፋይሉ መጠን ከ10 ሜጋባይት መብለጥ የለበትም።',
    });
    return;
  }

  const fileId = `file_${crypto.randomUUID()}`;
  const storedName = `${fileId}${ext}`;
  const targetPath = resolveSafeUploadPath(storedName);
  if (!targetPath) {
    res.status(400).json({ error: 'የፋይል ስም ትክክል አይደለም።' });
    return;
  }

  try {
    await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.promises.writeFile(targetPath, buffer, { flag: 'wx' });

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
  } catch {
    res.status(500).json({ error: 'ፋይሉን በአገልጋዩ ላይ ማስቀመጥ አልተቻለም።' });
  }
});

fileRoutes.get(
  '/:id',
  attachOptionalAuth,
  (req: AuthenticatedRequest, res) => {
    const fileId = String(req.params.id || '').trim();
    const db = loadDatabase();
    const meta = db.files.find((f) => f.id === fileId);
    if (!meta) {
      res.status(404).json({ error: 'ፋይሉ አልተገኘም።' });
      return;
    }

    const fileUrl = `/api/files/${fileId}`;
    const isReferencedByPublic =
      db.documents.some(
        (d) =>
          d.fileUrl === fileUrl &&
          d.status === 'APPROVED' &&
          d.isPublic === true
      ) ||
      db.newsPosts.some(
        (p) => p.imageUrl === fileUrl && p.publishedToPublic === true
      );

    if (!isReferencedByPublic) {
      const acc = req.account;
      if (!acc) {
        res.status(401).json({
          error: 'ይህን የውስጥ ፋይል ለማየት እባክዎ በመለያዎ ይግቡ።',
        });
        return;
      }

      if (!isSupervisorRole(acc)) {
        const matchingDocs = db.documents.filter((d) => d.fileUrl === fileUrl);
        if (matchingDocs.length > 0) {
          const docAllowed = matchingDocs.some((d) => {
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
          });
          if (!docAllowed) {
            res.status(403).json({
              error: 'ይህን የውስጥ ሰነድ የማየት ፈቃድ የለዎትም።',
            });
            return;
          }
        }

        const matchingNews = db.newsPosts.filter((p) => p.imageUrl === fileUrl);
        const matchingMinutes = (db.familyMeetingMinutes || []).filter((m: any) => m.fileUrl === fileUrl);
        if (matchingDocs.length === 0 && matchingNews.length === 0 && matchingMinutes.length > 0) {
          const minuteAllowed = matchingMinutes.some((m: any) => {
            if (isSupervisorRole(acc)) return true;
            if (acc.role === 'COORDINATOR' && acc.sectorId === 'politics') return true;
            if (acc.role === 'FAMILY_CHAIR') return m.familyId === acc.familyId;
            return false;
          });
          if (!minuteAllowed) {
            res.status(403).json({ error: 'ይህን የቤተሰብ ውይይት ሰነድ የማየት ፈቃድ የለዎትም።' });
            return;
          }
        }
        if (matchingDocs.length === 0 && matchingMinutes.length === 0 && matchingNews.length > 0) {
          const newsAllowed = matchingNews.some(
            (p) =>
              p.publishedToPublic ||
              (acc.role === 'NEWS_COMMITTEE_MEMBER' &&
                p.committeeId === acc.committeeId) ||
              (acc.role === 'COORDINATOR' &&
                sectorToCommittee(acc.sectorId) === p.committeeId)
          );
          if (!newsAllowed) {
            res.status(403).json({
              error: 'ይህን ፋይል የማየት ፈቃድ የለዎትም።',
            });
            return;
          }
        }

        const matchingExperience = db.experienceMedia.filter(
          (m) => m.url === fileUrl
        );
        if (
          matchingDocs.length === 0 &&
          matchingNews.length === 0 &&
          matchingExperience.length > 0 &&
          acc.role === 'NEWS_COMMITTEE_MEMBER'
        ) {
          res.status(403).json({
            error: 'ይህን የተሞክሮ ፋይል የማየት ፈቃድ የለዎትም።',
          });
          return;
        }

        const isAvatar = db.accounts.some((a) => a.avatarUrl === fileUrl);
        if (
          matchingDocs.length === 0 &&
          matchingNews.length === 0 &&
          matchingExperience.length === 0 &&
          !isAvatar &&
          meta.uploadedById !== acc.id
        ) {
          res.status(403).json({
            error: 'ይህን ፋይል የማየት ፈቃድ የለዎትም።',
          });
          return;
        }
      }
    }

    const targetPath = resolveSafeUploadPath(meta.storedName);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'ፋይሉ በማህደር ውስጥ አልተገኘም።' });
      return;
    }

    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(meta.originalName)}`
    );
    res.sendFile(targetPath);
  }
);
