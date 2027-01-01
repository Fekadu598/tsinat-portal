# የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል

Self-hosted web/PWA system for የጽናት ሕብረት (Woreda 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት).

## Main structure
- `src/` — frontend (React + Vite + TypeScript)
  - `src/pages/` role/workspace pages
  - `src/components/` shared UI/auth/layout components
  - `src/context/` app state/API orchestration
  - `src/services/` API client
  - `src/types/` shared frontend types
- `server/` — backend (Express + TypeScript)
  - `server/routes/` API routes (`auth`, `public`, `portal`, `files`)
  - `server/store.ts` data/file persistence
  - `server/pg.ts` Neon/Postgres connection and schema (`portal_state`, `portal_files`)
  - `server/security.ts` password/session helpers
  - `server/middleware.ts` auth/CORS guards
  - `server/seed.ts` initial data bootstrap
- `public/` — static assets/PWA icons
- `data/` — local fallback data (DB + uploads) *(ignored by git)*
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
npm run audit:i18n
npm run build
npm start
```

## Storage
- When `POSTGRES_URL` (or `POSTGRES_URL_NON_POOLING`) is set, the backend uses the connected Neon Postgres resource:
  - `public.portal_state` (row `id = 1`) holds the single JSONB state document.
  - `public.portal_files` stores uploaded file bytes as base64 blobs referenced by `/api/files/:id`.
  - Existing rows are never overwritten: file inserts use `ON CONFLICT (id) DO NOTHING`, and `portal_state` is updated atomically.
- Without a Postgres connection, local development falls back to `DATA_DIR` (default: `./data`) and `UPLOADS_DIR` (default: `./data/uploads`).

## Notes
- Backend serves the API and also serves the built frontend (`dist/`) when present.
- Set passcodes via environment variables (see `.env.example`); production requires `SESSION_SECRET` and the connected Neon `POSTGRES_URL` env vars.
