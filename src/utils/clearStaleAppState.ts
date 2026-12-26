/**
 * One-time startup cleanup for stale PWA/service-worker/browser caches and
 * legacy Hidase ghost-state storage keys. Runs before React mounts so a normal
 * reload after deployment immediately reflects authoritative server data.
 */
const CLEAN_BOOT_VERSION = 'tsinat_clean_boot_v3';
const LEGACY_GHOST_KEYS = [
  'tsinat_hidase_minute_ghost_ids_v1',
  'tsinat_hidase_ghost_minutes_v1',
];

function safeRemoveStorageKeys(): void {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (const key of LEGACY_GHOST_KEYS) storage.removeItem(key);
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }
}

async function unregisterServiceWorkers(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map((registration) => registration.unregister().catch(() => false))
    );
  } catch {
    // Service Worker API unavailable.
  }
}

async function clearBrowserCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)));
  } catch {
    // Cache Storage unavailable.
  }
}

export async function clearStaleAppState(): Promise<void> {
  safeRemoveStorageKeys();

  let alreadyClean = false;
  try {
    alreadyClean = window.sessionStorage.getItem(CLEAN_BOOT_VERSION) === '1';
  } catch {
    alreadyClean = false;
  }
  if (alreadyClean) return;

  await Promise.all([unregisterServiceWorkers(), clearBrowserCaches()]);
  try {
    window.sessionStorage.setItem(CLEAN_BOOT_VERSION, '1');
  } catch {
    // Storage may be unavailable.
  }
}
