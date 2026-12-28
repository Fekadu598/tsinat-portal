// Client-side Vite env typing kept local to src/ so Vercel's serverless
// TypeScript transpilation (api/[...path].ts) does not try to resolve
// client-only ambient type libraries (TS2688: vite/client, vite-plugin-pwa/client).
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_USE_EXTERNAL_API?: string;
  readonly PROD?: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css';
