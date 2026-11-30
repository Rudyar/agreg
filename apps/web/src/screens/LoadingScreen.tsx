import { LoaderCircle } from 'lucide-react';

export function LoadingScreen() {
  return (
    <main
      className="flex min-h-svh items-center justify-center"
      aria-busy="true"
    >
      <LoaderCircle className="size-6 animate-spin text-muted-foreground" />
      <span className="sr-only">Loading</span>
    </main>
  );
}
