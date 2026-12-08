// The few parts of the YouTube IFrame Player API the player uses, and its
// loader. Docs: https://developers.google.com/youtube/iframe_api_reference

export type YTPlayer = {
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
};

/** PlayerState values sent to onStateChange. */
export const YT_ENDED = 0;
export const YT_PLAYING = 1;
export const YT_PAUSED = 2;

type YTPlayerOptions = {
  /** youtube-nocookie: no tracking cookie until the video plays. */
  host?: string;
  videoId: string;
  width?: string;
  height?: string;
  playerVars?: Record<string, number | string>;
  events?: {
    onReady?: () => void;
    onStateChange?: (event: { data: number }) => void;
    onError?: (event: { data: number }) => void;
  };
};

type YTNamespace = {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer;
};

declare global {
  // Only an interface can extend the global Window.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const SCRIPT_URL = 'https://www.youtube.com/iframe_api';

let loading: Promise<YTNamespace> | null = null;

/** Loads the API script once, then resolves with window.YT. */
export function loadIframeApi(): Promise<YTNamespace> {
  loading ??= new Promise<YTNamespace>((resolve, reject) => {
    const ready = window.YT;
    if (ready) {
      resolve(ready);
      return;
    }
    window.onYouTubeIframeAPIReady = () => {
      if (window.YT) resolve(window.YT);
      else reject(new Error('YouTube player failed to load.'));
    };
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = () => {
      // Let a later open try again (offline, blocker...).
      loading = null;
      reject(new Error('YouTube player failed to load.'));
    };
    document.head.append(script);
  });
  return loading;
}
