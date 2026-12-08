import { useState } from 'react';
import { useAuth } from 'react-oidc-context';
import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { takeSignedOutReason } from '@/auth/session';
import { CenteredCard } from './CenteredCard';

export function SignInScreen() {
  const auth = useAuth();
  const [reason] = useState(takeSignedOutReason);
  const [error, setError] = useState<string | null>(null);
  const redirecting = auth.activeNavigator === 'signinRedirect';

  const signIn = async () => {
    setError(null);
    try {
      await auth.signinRedirect();
    } catch {
      // Usually Cognito unreachable (discovery document failed to load).
      setError('Could not reach the sign-in service. Try again.');
    }
  };

  return (
    <CenteredCard
      title="Everything you follow, in one feed"
      description="Sign in to see your feed."
    >
      <div className="grid gap-4">
        {reason === 'expired' && (
          <Alert>
            <CircleAlert />
            <AlertDescription>
              Your session expired. Sign in again.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button
          className="w-full"
          disabled={redirecting}
          onClick={() => void signIn()}
        >
          {redirecting ? 'Redirecting…' : 'Sign in with Google'}
        </Button>
      </div>
    </CenteredCard>
  );
}
