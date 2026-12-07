import type { SourceInfo } from './index';

export const youtube: SourceInfo = {
  label: 'YouTube',
  itemUrl: id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
  creatorUrl: id => `https://www.youtube.com/channel/${encodeURIComponent(id)}`,
  collectionUrl: id =>
    `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`,
  // youtube-nocookie: no tracking cookie until the video plays.
  embedUrl: id =>
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0`
};
