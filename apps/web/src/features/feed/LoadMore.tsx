import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

/** Loads the next page when it scrolls into view, or on click. */
export function LoadMore({
  loading,
  auto,
  onLoad
}: {
  loading: boolean;
  auto: boolean;
  onLoad: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const onLoadRef = useRef(onLoad);
  useEffect(() => {
    onLoadRef.current = onLoad;
  });

  useEffect(() => {
    const element = ref.current;
    // A fresh observer after each page reports at once if the button is
    // still in view, so a tall screen keeps filling.
    if (!element || !auto || loading) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) onLoadRef.current();
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [auto, loading]);

  return (
    <Button ref={ref} variant="outline" disabled={loading} onClick={onLoad}>
      {loading ? 'Loading…' : 'Load more'}
    </Button>
  );
}
