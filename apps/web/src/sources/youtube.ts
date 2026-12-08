import type { SourceInfo } from './index';
import { YouTubePlayer } from './YouTubePlayer';

export const youtube: SourceInfo = {
  label: 'YouTube',
  itemUrl: id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
  creatorUrl: id => `https://www.youtube.com/channel/${encodeURIComponent(id)}`,
  collectionUrl: id =>
    `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`,
  Player: YouTubePlayer
};
