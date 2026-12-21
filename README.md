<<<<<<< HEAD
﻿# የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል

Self-hosted web/PWA system for የጽናት ሕብረት (Woreda 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት).

## Main structure
- `src/` — frontend (React + Vite + TypeScript)
  - `src/pages/` role/workspace pages
  - `src/components/` shared UI/auth/layout components
  - `src/context/` app state/API orchestration
  - `src/services/` API client
  - `src/types/` shared frontend types
- `server/` — backend (Express + TypeScript, JSON persistence)
  - `server/routes/` API routes (`auth`, `public`, `portal`, `files`)
  - `server/store.ts` data persistence (atomic write + backups/recovery)
  - `server/security.ts` password/session helpers
  - `server/middleware.ts` auth/CORS guards
  - `server/seed.ts` initial data bootstrap
- `public/` — static assets/PWA icons
- `data/` — runtime data (DB + uploads) *(ignored by git)*
- `dist/` — production build output
- `archive/` — old/unused snapshots (not used by the app)

## Run
```bash
npm install
npm run dev
```

## Build / verify
```bash
npm run lint
npm run build
npm start
```

## Notes
- Backend serves API and also serves built frontend (`dist/`) when present.
- Persistent data is stored under `DATA_DIR` (default: `./data`) with atomic writes and backup snapshots.
- Uploaded files are stored under `UPLOADS_DIR` (default: `./data/uploads`).
=======
# tsinat-portal
>>>>>>> 2592a275cccec9cf27eb740aed70ae5d52353830
