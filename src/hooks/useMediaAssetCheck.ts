import { useEffect, useState } from 'react';
import type { MediaAssetStatus } from '../types';
import { EXPECTED_REFERENCE_ASSETS } from '../utils/constants';

export function useMediaAssetCheck(): {
  assets: MediaAssetStatus[];
  missingAssets: MediaAssetStatus[];
  loading: boolean;
} {
  const [assets, setAssets] = useState<MediaAssetStatus[]>(() =>
    EXPECTED_REFERENCE_ASSETS.map((item) => ({
      ...item,
      available: false,
      checked: false,
    }))
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifyAssets() {
      const results = await Promise.all(
        EXPECTED_REFERENCE_ASSETS.map(async (item) => {
          try {
            const response = await fetch(item.path, { method: 'HEAD' });
            const contentType = response.headers.get('content-type') || '';
            const isImage = response.ok && contentType.startsWith('image/');
            if (!isImage) {
              console.warn(`[U.G.E.M Asset Check] الملف غير موجود أو غير صالح: ${item.path}`);
            }
            return {
              ...item,
              available: isImage,
              checked: true,
            };
          } catch {
            console.warn(`[U.G.E.M Asset Check] تعذر الوصول إلى الملف: ${item.path}`);
            return {
              ...item,
              available: false,
              checked: true,
            };
          }
        })
      );

      if (active) {
        setAssets(results);
        setLoading(false);
      }
    }

    void verifyAssets();

    return () => {
      active = false;
    };
  }, []);

  const missingAssets = assets.filter((asset) => asset.checked && !asset.available);

  return { assets, missingAssets, loading };
}
