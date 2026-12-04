import { useEffect, useRef, useState } from 'react';
import { SessionExpiredError } from '@/api/errors';
import { YOUTUBE_CALLBACK_PATH, finishConnect } from '@/api/youtube';
import { Button } from '@/components/ui/button';
import { CenteredCard } from '@/screens/CenteredCard';

type Callback =
  | { status: 'working'; code: string; state: string }
  | { status: 'error'; message: string };

/** Where Google sends the browser back after the YouTube consent screen. */
export function YouTubeCallbackScreen() {
  const [callback, setCallback] = useState(readCallback);
  // A code works once. StrictMode runs effects twice in dev: post only once.
  const posted = useRef(false);

  useEffect(() => {
    // Drop code and state from the address bar and the history.
    window.history.replaceState({}, document.title, YOUTUBE_CALLBACK_PATH);

    if (callback.status !== 'working' || posted.current) return;
    posted.current = true;

    finishConnect(callback.code, callback.state).then(
      () => {
        window.location.replace('/');
      },
      (error: unknown) => {
        // An expired session already signed the user out.
        if (error instanceof SessionExpiredError) return;
        setCallback({
          status: 'error',
          message: error instanceof Error ? error.message : 'Connection failed.'
        });
      }
    );
  }, [callback]);

  if (callback.status === 'working') {
    return (
      <CenteredCard
        title="Connecting YouTube"
        description="Saving your YouTube access…"
      />
    );
  }

  return (
    <CenteredCard title="YouTube not connected" description={callback.message}>
      <Button
        className="w-full"
        onClick={() => {
          window.location.replace('/settings');
        }}
      >
        Back to settings
      </Button>
    </CenteredCard>
  );
}

function readCallback(): Callback {
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');
  const code = params.get('code');
  const state = params.get('state');

  if (error === 'access_denied') {
    return { status: 'error', message: 'You cancelled the connection.' };
  }
  if (error) {
    return { status: 'error', message: `Google refused it (${error}).` };
  }
  if (!code || !state) {
    return {
      status: 'error',
      message: 'This link is incomplete. Start again from Settings.'
    };
  }
  return { status: 'working', code, state };
}
