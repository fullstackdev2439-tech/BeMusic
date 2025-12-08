import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {findYoutubeVideosForTrack} from '@app/web-player/tracks/requests/find-youtube-videos-for-track';
import {MediaItem, YoutubeMediaItem} from '@common/player/media-item';
import {apiClient} from '@common/http/query-client';
import {Track} from '@app/web-player/tracks/track';
import {playerOverlayState} from '@app/web-player/state/player-overlay-store';
import {loadMediaItemTracks} from '@app/web-player/requests/load-media-item-tracks';
import {tracksToMediaItems} from '@app/web-player/tracks/utils/track-to-media-item';
import {PlayerStoreOptions} from '@common/player/state/player-store-options';
import {
  YouTubePlayerState,
  YoutubeProviderError,
  YoutubeProviderInternalApi,
} from '@common/player/providers/youtube/youtube-types';
import {toast} from '@ui/toast/toast';
import {message} from '@ui/i18n/message';

// used to track play history for logging plays on backend (prevents logging play twice, unless track is fully played)
const trackPlays = new Set<number>();

// this is needed in order to stop YouTube embed from trying to
// cue a video that will error out while valid video is already playing
const failedVideoId = ' ';

// list of video Ids for which YouTube embed errored out
const failedVideoIds = new Set<string>();
let tracksSkippedDueToError = 0;

// Gapless playback: track pre-loading state
interface PreloadedTrack {
  mediaItem: MediaItem<Track>;
  resolvedSrc?: string;
}
let preloadedNextTrack: PreloadedTrack | null = null;
let isPreloading = false;
// Time in seconds before track end to start pre-loading next track
const PRELOAD_THRESHOLD_SECONDS = 5;

/**
 * Core function to resolve YouTube video ID for a track
 * This does the actual API call without checking pre-loaded cache
 */
async function resolveYoutubeSrcCore(
  media: YoutubeMediaItem<Track>,
): Promise<string> {
  const results = await findYoutubeVideosForTrack(media.meta!);
  // Find first video ID that did not error out yet
  const match = results?.find(r => !failedVideoIds.has(`${r.id}`))?.id;
  return match || failedVideoId;
}

async function resolveSrc(
  media: YoutubeMediaItem<Track>,
): Promise<YoutubeMediaItem> {
  // Check if this track was pre-loaded for gapless playback
  if (preloadedNextTrack?.mediaItem.id === media.id && preloadedNextTrack.resolvedSrc) {
    console.log('[Gapless] Using pre-loaded src for:', media.meta?.name);
    const resolvedSrc = preloadedNextTrack.resolvedSrc;
    // Clear the pre-loaded track since we're using it now
    clearPreloadedTrack();
    return {
      ...media,
      src: resolvedSrc,
    };
  }
  
  const src = await resolveYoutubeSrcCore(media);
  return {
    ...media,
    src,
  };
}

/**
 * Pre-load the next track for gapless playback
 * This resolves YouTube src if needed and caches it
 */
async function preloadNextTrack(
  nextMedia: MediaItem<Track> | undefined,
): Promise<void> {
  if (!nextMedia || isPreloading) return;
  
  // Don't pre-load if it's the same track we already pre-loaded
  if (preloadedNextTrack?.mediaItem.id === nextMedia.id) return;
  
  isPreloading = true;
  
  try {
    let resolvedSrc: string | undefined;
    
    // If it's a YouTube track that needs src resolution
    if (nextMedia.provider === 'youtube' && nextMedia.src === 'resolve') {
      // Use core function to avoid recursion
      resolvedSrc = await resolveYoutubeSrcCore(nextMedia as YoutubeMediaItem<Track>);
    }
    
    preloadedNextTrack = {
      mediaItem: nextMedia,
      resolvedSrc,
    };
    
    console.log('[Gapless] Pre-loaded next track:', nextMedia.meta?.name);
  } catch (error) {
    console.warn('[Gapless] Failed to pre-load next track:', error);
    preloadedNextTrack = null;
  } finally {
    isPreloading = false;
  }
}

/**
 * Get the next media item from the queue
 */
function getNextMediaFromState(state: any): MediaItem<Track> | undefined {
  const {shuffledQueue, cuedMedia, repeat} = state;
  
  if (!cuedMedia || !shuffledQueue?.length) return undefined;
  
  const currentIndex = shuffledQueue.findIndex(
    (item: MediaItem) => item.id === cuedMedia.id
  );
  
  if (currentIndex === -1) return undefined;
  
  // Get next track based on repeat mode
  if (currentIndex < shuffledQueue.length - 1) {
    return shuffledQueue[currentIndex + 1];
  } else if (repeat === 'all') {
    // Loop back to first track
    return shuffledQueue[0];
  }
  
  return undefined;
}

/**
 * Clear pre-loaded track cache
 */
function clearPreloadedTrack(): void {
  preloadedNextTrack = null;
}

function setMediaSessionMetadata(media: MediaItem<Track>) {
  if ('mediaSession' in navigator) {
    const track = media.meta;
    if (!track) return;
    const image = track.image || track.album?.image;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.name,
      artist: track.artists?.[0]?.name,
      album: track.album?.name,
      artwork: image
        ? [
            {
              src: image,
              sizes: '300x300',
              type: 'image/jpg',
            },
          ]
        : undefined,
    });
  }
}

export const playerStoreOptions: Partial<PlayerStoreOptions> = {
  persistQueueInLocalStorage: true,
  defaultVolume: getBootstrapData().settings.player?.default_volume,
  setMediaSessionMetadata,
  youtube: {
    srcResolver: resolveSrc,
    onStateChange: state => {
      if (state === YouTubePlayerState.Playing) {
        tracksSkippedDueToError = 0;
      }
    },
  },
  onBeforePlay: () => {
    const player = getBootstrapData().settings.player;
    // on mobile, YouTube embed playback needs to be started via user gesture
    // on YouTube embed itself, starting it with custom play button will not work
    if (
      player?.mobile?.auto_open_overlay &&
      // check if mobile
      window.matchMedia('(max-width: 768px)').matches
    ) {
      playerOverlayState.open();
      // wait for overlay animation to complete
      return new Promise<void>(resolve => setTimeout(() => resolve(), 151));
    }
  },
  loadMoreMediaItems: async media => {
    if (media?.groupId) {
      const tracks = await loadMediaItemTracks(
        media.groupId as string,
        media.meta,
      );
      return tracksToMediaItems(tracks);
    }
  },
  listeners: {
    // change document title to currently cued track name
    cued: ({state: {cuedMedia}}) => {
      if (!cuedMedia) return;
      const site_name = getBootstrapData().settings.branding.site_name;
      let title = `${cuedMedia.meta.name}`;
      const artistName = cuedMedia.meta.artists?.[0]?.name;

      if (artistName) {
        title = `${title} - ${artistName} - ${site_name}`;
      } else {
        title = `${title} - ${site_name}`;
      }

      document.title = title;
    },
    // Gapless playback: pre-load next track when approaching end of current track
    progress: ({currentTime, state}) => {
      const {mediaDuration, repeat} = state;
      
      // Don't pre-load if repeat mode is 'one' (same track will repeat)
      if (repeat === 'one') return;
      
      // Check if we're within the pre-load threshold (5 seconds before end)
      const timeRemaining = mediaDuration - currentTime;
      
      if (timeRemaining > 0 && timeRemaining <= PRELOAD_THRESHOLD_SECONDS && mediaDuration > PRELOAD_THRESHOLD_SECONDS) {
        const nextMedia = getNextMediaFromState(state);
        if (nextMedia) {
          preloadNextTrack(nextMedia);
        }
      }
    },
    // Clear pre-loaded track when a new track is cued
    beforeCued: () => {
      clearPreloadedTrack();
    },
    play: ({state: {cuedMedia, pause}}) => {
      // prevent playback if user does not have permission to play music
      const hasPermission = userHasPlayPermission();
      if (!hasPermission) {
        toast.danger(
          message('Your current plan does not allow music playback.'),
        );
        pause();
        return;
      }
      // log track play
      if (cuedMedia && !trackPlays.has(cuedMedia.meta.id)) {
        trackPlays.add(cuedMedia.meta.id);
        apiClient.post(`tracks/plays/${cuedMedia.meta.id}/log`, {
          queueId: cuedMedia.groupId,
        });
      }
    },
    playbackEnd: ({state: {cuedMedia}}) => {
      // clear track play
      if (cuedMedia) {
        trackPlays.delete(cuedMedia.meta.id);
      }
    },
    error: async ({
      sourceEvent,
      state: {cuedMedia, providerApi, providerName, emit},
    }) => {
      const e = sourceEvent as YoutubeProviderError;
      if (providerName === 'youtube' && providerApi) {
        //const provider = state.provider as YoutubeProvider;
        logYoutubeError(e);

        if (e.videoId) {
          failedVideoIds.add(`${e.videoId}`);
        }

        const media = cuedMedia
          ? await resolveSrc(cuedMedia as YoutubeMediaItem)
          : null;

        // try to play alternative videos we fetched
        if (media?.src && media?.src !== failedVideoId) {
          await (
            providerApi.internalProviderApi as YoutubeProviderInternalApi
          ).loadVideoById(media.src);
          providerApi.play();

          // there are no more alternative videos to try, we can error out
        } else {
          tracksSkippedDueToError++;

          // try to play up to two next queued tracks if we can't play
          // a video for this one. If we can't play 3 tracks in a row
          // we can assume there's an issue with YouTube API and bail
          if (tracksSkippedDueToError <= 2) {
            emit('playbackEnd');
          }
        }
      } else {
        tracksSkippedDueToError = 0;
      }
    },
  },
  onDestroy: () => {
    tracksSkippedDueToError = 0;
    // Clean up gapless playback state
    clearPreloadedTrack();
    isPreloading = false;
  },
};

function logYoutubeError(e: YoutubeProviderError) {
  const code = e?.code;
  if (!e || !e.videoId) return;
  apiClient.post('youtube/log-client-error', {
    code,
    videoUrl: e.videoId,
  });
}

function userHasPlayPermission(): boolean {
  const user = getBootstrapData().user;
  const guest_role = getBootstrapData().guest_role;
  const permissions = user?.permissions || guest_role?.permissions;
  return (
    permissions?.find(p => p.name === 'music.play' || p.name === 'admin') !=
    null
  );
}
