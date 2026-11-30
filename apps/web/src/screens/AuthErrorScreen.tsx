import { Button } from '@/components/ui/button';
import { CenteredCard } from './CenteredCard';

export function AuthErrorScreen({ message }: { message: string }) {
  return (
    <CenteredCard title="Sign-in failed" description={message}>
      {/* Back to a clean URL: never retries the failed callback, no loop. */}
      <Button
        className="w-full"
        onClick={() => {
          window.location.replace('/');
        }}
      >
        Try again
      </Button>
    </CenteredCard>
  );
}
