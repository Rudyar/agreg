import { useAuth } from 'react-oidc-context';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { YOUTUBE_CALLBACK_PATH } from '@/api/youtube';
import { useCrossTabSync } from '@/auth/useCrossTabSync';
import { FeedPage } from '@/features/feed/FeedPage';
import { FollowingPage } from '@/features/following/FollowingPage';
import { CollectionPage } from '@/features/library/CollectionPage';
import { LibraryPage } from '@/features/library/LibraryPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { YouTubeCallbackScreen } from '@/features/settings/YouTubeCallbackScreen';
import { AuthErrorScreen } from '@/screens/AuthErrorScreen';
import { LoadingScreen } from '@/screens/LoadingScreen';
import { SignInScreen } from '@/screens/SignInScreen';
import { AppShell } from './AppShell';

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
    const user = auth.user;
    return (
      <BrowserRouter>
        <Routes>
          <Route
            path={YOUTUBE_CALLBACK_PATH}
            element={<YouTubeCallbackScreen />}
          />
          <Route element={<AppShell user={user} />}>
            <Route index element={<FeedPage />} />
            <Route path="following" element={<FollowingPage />} />
            <Route path="library" element={<LibraryPage />} />
            <Route
              path="library/:source/:externalId"
              element={<CollectionPage />}
            />
            <Route path="settings" element={<SettingsPage user={user} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    );
  }

  if (auth.error?.source === 'signinCallback') {
    return <AuthErrorScreen message={auth.error.message} />;
  }

  return <SignInScreen />;
}
