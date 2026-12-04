import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

const PARAM = 'watch';

/** Router state on entries the app pushed, so closing can go Back. */
type PlayerState = { player?: boolean } | null;

/**
 * The open item lives in the URL (?watch=youtube%23id): Back closes the
 * player on phones, and a reload or a shared link reopens the same video.
 */
export function usePlayer() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const openId = params.get(PARAM);

  const close = useCallback(() => {
    if ((location.state as PlayerState)?.player) {
      void navigate(-1);
      return;
    }
    setParams(
      current => {
        current.delete(PARAM);
        return current;
      },
      { replace: true }
    );
  }, [location.state, navigate, setParams]);

  return { openId, close };
}

/** Link target that opens the player on an item, for <Link to state>. */
export function playerLink(id: string) {
  return {
    to: { search: `?${PARAM}=${encodeURIComponent(id)}` },
    state: { player: true } satisfies PlayerState
  };
}
