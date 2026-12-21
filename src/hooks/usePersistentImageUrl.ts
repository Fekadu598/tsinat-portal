import { useEffect, useState } from 'react';
import { fetchAuthorizedFileBlobUrl } from '../services/apiClient';

/**
 * Resolves an account avatar URL for rendering.
 *
 * Durable avatars are stored as `/api/files/<id>` and that endpoint requires
 * the Bearer auth token. A plain <img src> cannot send that header, so the
 * file is fetched with authorization and exposed as a blob URL. The blob URL
 * is revoked when the avatar changes or the component unmounts.
 */
export function usePersistentImageUrl(
  rawUrl: string | undefined | null
): string | undefined {
  const [resolvedUrl, setResolvedUrl] = useState<string | undefined>(() =>
    rawUrl && !rawUrl.startsWith('/api/files/') ? rawUrl : undefined
  );

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;

    if (!rawUrl) {
      setResolvedUrl(undefined);
      return () => {
        active = false;
      };
    }

    if (!rawUrl.startsWith('/api/files/')) {
      setResolvedUrl(rawUrl);
      return () => {
        active = false;
      };
    }

    setResolvedUrl(undefined);
    fetchAuthorizedFileBlobUrl(rawUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setResolvedUrl(url);
      })
      .catch(() => {
        // Keep the session intact; fall back to initials if the photo can't load.
        if (active) setResolvedUrl(undefined);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rawUrl]);

  return resolvedUrl;
}
