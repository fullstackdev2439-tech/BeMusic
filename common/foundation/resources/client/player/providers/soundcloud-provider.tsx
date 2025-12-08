import {PlayerStoreContext} from '@common/player/player-context';
import {useContext, useEffect, useRef, useCallback} from 'react';
import {usePlayerStore} from '@common/player/hooks/use-player-store';

declare global {
  interface Window {
    SC?: {
      Widget: {
        (iframe: HTMLIFrameElement): SoundCloudWidget;
        Events: {
          READY: string;
          PLAY: string;
          PAUSE: string;
          FINISH: string;
          PLAY_PROGRESS: string;
          ERROR: string;
        };
      };
    };
  }
}

interface SoundCloudWidget {
  bind(event: string, callback: (data?: any) => void): void;
  unbind(event: string): void;
  load(url: string, options?: {auto_play?: boolean; callback?: () => void}): void;
  play(): void;
  pause(): void;
  toggle(): void;
  seekTo(milliseconds: number): void;
  setVolume(volume: number): void;
  getVolume(callback: (volume: number) => void): void;
  getDuration(callback: (duration: number) => void): void;
  getPosition(callback: (position: number) => void): void;
  getSounds(callback: (sounds: any[]) => void): void;
  getCurrentSound(callback: (sound: any) => void): void;
  getCurrentSoundIndex(callback: (index: number) => void): void;
  isPaused(callback: (paused: boolean) => void): void;
}

let widgetApiLoaded = false;
let widgetApiLoadPromise: Promise<void> | null = null;

function loadWidgetApi(): Promise<void> {
  if (widgetApiLoaded) {
    return Promise.resolve();
  }
  if (widgetApiLoadPromise) {
    return widgetApiLoadPromise;
  }

  widgetApiLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://w.soundcloud.com/player/api.js';
    script.async = true;
    script.onload = () => {
      widgetApiLoaded = true;
      resolve();
    };
    script.onerror = () => {
      reject(new Error('Failed to load SoundCloud Widget API'));
    };
    document.head.appendChild(script);
  });

  return widgetApiLoadPromise;
}

export function SoundcloudProvider() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const widgetRef = useRef<SoundCloudWidget | null>(null);
  const store = useContext(PlayerStoreContext);
  const cuedMedia = usePlayerStore(s => s.cuedMedia);
  const internalStateRef = useRef({
    duration: 0,
    currentTime: 0,
    isReady: false,
  });

  // Get the track URL from the src - need to convert API URL to track URL
  const getTrackUrl = useCallback((src: string): string => {
    // If src contains soundcloud:tracks:ID format or is already a soundcloud.com URL
    if (src.includes('soundcloud.com/')) {
      // Extract track permalink from soundcloud.com URL
      const match = src.match(/soundcloud\.com\/([^?]+)/);
      if (match) {
        return `https://soundcloud.com/${match[1]}`;
      }
    }
    // If it's an API URL with track ID, we need the track's permalink_url
    // For now, we'll use the cuedMedia meta which should have soundcloud_url
    const meta = cuedMedia?.meta as any;
    if (meta?.soundcloud_url) {
      return meta.soundcloud_url;
    }
    // Fallback - return the src as-is
    return src;
  }, [cuedMedia]);

  const registerApi = useCallback(() => {
    const widget = widgetRef.current;
    if (!widget) return;

    store.setState({
      providerApi: {
        play: () => {
          widget.play();
        },
        pause: () => {
          widget.pause();
        },
        stop: () => {
          widget.pause();
          widget.seekTo(0);
        },
        seek: (time: number) => {
          widget.seekTo(time * 1000); // SoundCloud uses milliseconds
        },
        setVolume: (volume: number) => {
          widget.setVolume(volume); // SoundCloud uses 0-100
        },
        setMuted: (muted: boolean) => {
          if (muted) {
            widget.setVolume(0);
          } else {
            widget.setVolume(store.getState().volume);
          }
        },
        setPlaybackRate: () => {
          // SoundCloud widget doesn't support playback rate
        },
        setPlaybackQuality: () => {
          // SoundCloud widget doesn't support quality selection
        },
        getCurrentTime: () => {
          return internalStateRef.current.currentTime;
        },
        getSrc: () => {
          return cuedMedia?.src;
        },
      },
    });
  }, [store, cuedMedia]);

  useEffect(() => {
    let mounted = true;

    const initWidget = async () => {
      await loadWidgetApi();

      if (!mounted || !iframeRef.current || !window.SC) return;

      const widget = window.SC.Widget(iframeRef.current);
      widgetRef.current = widget;

      const Events = window.SC.Widget.Events;

      widget.bind(Events.READY, () => {
        if (!mounted) return;
        internalStateRef.current.isReady = true;
        registerApi();

        widget.getDuration((duration: number) => {
          internalStateRef.current.duration = duration / 1000;
          store.getState().emit('durationChange', {duration: duration / 1000});
        });

        // Set initial volume
        widget.setVolume(store.getState().volume);
      });

      widget.bind(Events.PLAY, () => {
        if (!mounted) return;
        store.getState().emit('play');
      });

      widget.bind(Events.PAUSE, () => {
        if (!mounted) return;
        store.getState().emit('pause');
      });

      widget.bind(Events.FINISH, () => {
        if (!mounted) return;
        store.getState().emit('playbackEnd');
      });

      widget.bind(Events.PLAY_PROGRESS, (data: {currentPosition: number; relativePosition: number}) => {
        if (!mounted) return;
        const currentTime = data.currentPosition / 1000;
        internalStateRef.current.currentTime = currentTime;
        store.getState().emit('progress', {currentTime});
      });

      widget.bind(Events.ERROR, () => {
        if (!mounted) return;
        store.getState().emit('error', {fatal: true});
      });
    };

    initWidget();

    return () => {
      mounted = false;
      if (widgetRef.current && window.SC) {
        const Events = window.SC.Widget.Events;
        widgetRef.current.unbind(Events.READY);
        widgetRef.current.unbind(Events.PLAY);
        widgetRef.current.unbind(Events.PAUSE);
        widgetRef.current.unbind(Events.FINISH);
        widgetRef.current.unbind(Events.PLAY_PROGRESS);
        widgetRef.current.unbind(Events.ERROR);
      }
    };
  }, [store, registerApi]);

  // Load new track when cuedMedia changes
  useEffect(() => {
    const widget = widgetRef.current;
    if (!widget || !cuedMedia?.src || !internalStateRef.current.isReady) return;

    const trackUrl = getTrackUrl(cuedMedia.src);
    widget.load(trackUrl, {
      auto_play: false,
      callback: () => {
        widget.getDuration((duration: number) => {
          internalStateRef.current.duration = duration / 1000;
          store.getState().emit('durationChange', {duration: duration / 1000});
        });
      },
    });
  }, [cuedMedia?.src, getTrackUrl, store]);

  if (!cuedMedia?.src) {
    return null;
  }

  const trackUrl = getTrackUrl(cuedMedia.src);
  const embedUrl = `https://w.soundcloud.com/player/?url=${encodeURIComponent(trackUrl)}&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false`;

  return (
    <iframe
      ref={iframeRef}
      className="h-full w-full"
      scrolling="no"
      frameBorder="no"
      allow="autoplay"
      src={embedUrl}
    />
  );
}

