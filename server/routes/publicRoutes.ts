import { Router } from 'express';
import { loadDatabase } from '../store.ts';

export const publicRoutes = Router();

publicRoutes.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'tsinat-hibret-w12-api',
    timestamp: new Date().toISOString(),
  });
});

// Strict Public Home Boundary: returns ONLY items explicitly published to Public:
// 1. News (ዜናዎች)
// 2. Selected Approved Public Documents (የተመረጡ ዶክመንቶች)
// 3. Call Announcements (የጥሪ ማስታወቂያዎች)
publicRoutes.get('/public', (_req, res) => {
  const db = loadDatabase();

  const newsPosts = db.newsPosts
    .filter((p) => p.publishedToPublic)
    .map((p) => ({ ...p }));

  const publicDocuments = db.documents
    .filter((d) => d.status === 'APPROVED' && d.isPublic === true)
    .map((d) => ({
      id: d.id,
      docCode: d.docCode,
      titleAm: d.titleAm,
      category: d.category,
      date: d.date,
      submittedBy: d.submittedBy,
      summaryAm: d.summaryAm,
      fileUrl: d.fileUrl,
      fileName: d.fileName,
      status: d.status,
      isPublic: true,
      approvedBy: d.approvedBy,
      approvedDate: d.approvedDate,
    }));

  const callAnnouncements = db.callAnnouncements
    .filter((c) => c.publishedToPublic)
    .map((c) => ({ ...c }));

  res.json({
    newsPosts,
    publicDocuments,
    callAnnouncements,
  });
});
