import { Router } from 'express';
import { ensureStoreReady, isPostgresStore } from '../store.ts';

export const publicRoutes = Router();

publicRoutes.get('/health', async (_req, res) => {
  try {
    const db = await ensureStoreReady();
    res.json({
      ok: true,
      service: 'tsinat-hibret-w12-api',
      storage: isPostgresStore() ? 'postgres' : 'local',
      accounts: db.accounts.length,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const diagnostics = err instanceof Error ? err.message : String(err || 'Unknown error');
    console.error('[health] store unavailable:', diagnostics);
    res.status(503).json({
      ok: false,
      service: 'tsinat-hibret-w12-api',
      code: /POSTGRES_URL|DATABASE_URL/.test(diagnostics)
        ? 'DATABASE_NOT_CONFIGURED'
        : 'DATABASE_UNAVAILABLE',
      diagnostics,
      timestamp: new Date().toISOString(),
    });
  }
});

// Strict Public Home Boundary: returns ONLY items explicitly published to Public:
// 1. News
// 2. Selected Approved Public Documents
// 3. Call Announcements
publicRoutes.get('/public', async (_req, res) => {
  try {
    const db = await ensureStoreReady();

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
  } catch (err) {
    console.error('public route failed', err);
    res.status(500).json({ error: 'Failed to load public content.' });
  }
});
