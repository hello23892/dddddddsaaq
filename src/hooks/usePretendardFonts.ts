import { useEffect, useState } from 'react';
import * as Font from 'expo-font';

const PRETENDARD_CDN =
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/public/static';

export function usePretendardFonts(): boolean {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await Font.loadAsync({
          'Pretendard-Regular': { uri: `${PRETENDARD_CDN}/Pretendard-Regular.otf` },
          'Pretendard-Medium': { uri: `${PRETENDARD_CDN}/Pretendard-Medium.otf` },
          'Pretendard-SemiBold': { uri: `${PRETENDARD_CDN}/Pretendard-SemiBold.otf` },
          'Pretendard-Bold': { uri: `${PRETENDARD_CDN}/Pretendard-Bold.otf` },
          'Pretendard-ExtraBold': { uri: `${PRETENDARD_CDN}/Pretendard-ExtraBold.otf` },
        });
      } catch {
        // Fallback smoothly to iOS system font if offline
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return loaded;
}
