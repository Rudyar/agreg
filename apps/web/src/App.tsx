import { useAuth } from 'react-oidc-context';
import { YOUTUBE_CALLBACK_PATH } from '@/api/youtube';
import { useCrossTabSync } from '@/auth/useCrossTabSync';
import { AuthErrorScreen } from '@/screens/AuthErrorScreen';
import { FeedScreen } from '@/screens/FeedScreen';
import { LoadingScreen } from '@/screens/LoadingScreen';
import { SignInScreen } from '@/screens/SignInScreen';
import { YouTubeCallbackScreen } from '@/screens/YouTubeCallbackScreen';

export function App() {
  const auth = useAuth();
  useCrossTabSync();

  // Restoring the session or exchanging the callback code.
  if (auth.isLoading && auth.activeNavigator !== 'signinRedirect') {
    return <LoadingScreen />;
  }

  // A stored user counts as signed in even if the access token expired:
  // the API client refreshes it before the first call.
  if (auth.user) {
    return window.location.pathname === YOUTUBE_CALLBACK_PATH ? (
      <YouTubeCallbackScreen />
    ) : (
      <FeedScreen user={auth.user} />
    );
  }

  if (auth.error?.source === 'signinCallback') {
    return <AuthErrorScreen message={auth.error.message} />;
  }

  return <SignInScreen />;
}
