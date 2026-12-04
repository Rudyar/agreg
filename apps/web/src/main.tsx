import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from 'react-oidc-context';
import { App } from './app/App';
import { YOUTUBE_CALLBACK_PATH } from './api/youtube';
import { createUserManager } from './auth/userManager';
import { loadConfig } from './config';
import { ConfigErrorScreen } from './screens/ConfigErrorScreen';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root element not found');

const result = loadConfig();

createRoot(root).render(
  <StrictMode>
    {result.ok ? (
      <AuthProvider
        userManager={createUserManager(result.config)}
        // Google's YouTube redirect also carries ?code=&state=. Without this,
        // the Cognito library would take it for its own sign-in callback.
        skipSigninCallback={window.location.pathname === YOUTUBE_CALLBACK_PATH}
        onSigninCallback={() => {
          // Drop ?code=&state= from the URL and history: Back or refresh
          // can never replay a used code.
          window.history.replaceState({}, document.title, '/');
        }}
      >
        <App />
      </AuthProvider>
    ) : (
      <ConfigErrorScreen missing={result.missing} />
    )}
  </StrictMode>
);
