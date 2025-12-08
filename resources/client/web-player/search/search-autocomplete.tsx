import {SearchIcon} from '@ui/icons/material/Search';
import {message} from '@ui/i18n/message';
import {Item} from '@ui/forms/listbox/item';
import {ComboBox} from '@ui/forms/combobox/combobox';
import React, {cloneElement, ReactElement, useState} from 'react';
import {useTrans} from '@ui/i18n/use-trans';
import {useCombinedSearch} from '@app/web-player/search/requests/use-combined-search';
import {ARTIST_MODEL} from '@app/web-player/artists/artist';
import {ALBUM_MODEL} from '@app/web-player/albums/album';
import {TRACK_MODEL} from '@app/web-player/tracks/track';
import {USER_MODEL} from '@ui/types/user';
import {PLAYLIST_MODEL} from '@app/web-player/playlists/playlist';
import {Section} from '@ui/forms/listbox/section';
import {Trans} from '@ui/i18n/trans';
import {SmallArtistImage} from '@app/web-player/artists/artist-image/small-artist-image';
import {ArtistLinks} from '@app/web-player/artists/artist-links';
import {TrackImage} from '@app/web-player/tracks/track-image/track-image';
import {
  getUserProfileLink,
  UserProfileLink,
} from '@app/web-player/users/user-profile-link';
import {AlbumLink, getAlbumLink} from '@app/web-player/albums/album-link';
import {ArtistLink, getArtistLink} from '@app/web-player/artists/artist-link';
import {getTrackLink, TrackLink} from '@app/web-player/tracks/track-link';
import {UserImage} from '@app/web-player/users/user-image';
import {PlaybackToggleButton} from '@app/web-player/playable-item/playback-toggle-button';
import {PlayableModel} from '@app/web-player/playable-item/playable-model';
import clsx from 'clsx';
import {queueGroupId} from '@app/web-player/queue-group-id';
import {usePlayerStore} from '@common/player/hooks/use-player-store';
import {AlbumImage} from '@app/web-player/albums/album-image/album-image';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {
  getPlaylistLink,
  PlaylistLink,
} from '@app/web-player/playlists/playlist-link';
import {PlaylistImage} from '@app/web-player/playlists/playlist-image';
import {PlaylistOwnerName} from '@app/web-player/playlists/playlist-grid-item';
import {useListboxContext} from '@ui/forms/listbox/listbox-context';
import {AnimatePresence, m} from 'framer-motion';
import {useParams} from 'react-router';
import {DialogTrigger} from '@ui/overlays/dialog/dialog-trigger';
import {ArtistContextDialog} from '@app/web-player/artists/artist-context-dialog';
import {AlbumContextDialog} from '@app/web-player/albums/album-context-dialog';
import {TrackContextDialog} from '@app/web-player/tracks/context-dialog/track-context-dialog';
import {PlaylistContextDialog} from '@app/web-player/playlists/playlist-context-dialog';
import {opacityAnimation} from '@ui/animation/opacity-animation';

interface SearchAutocompleteProps {
  className?: string;
}
export function SearchAutocomplete({className}: SearchAutocompleteProps) {
  const {searchQuery} = useParams();
  const {trans} = useTrans();
  const navigate = useNavigate();
  const [query, setQuery] = useState(searchQuery || '');
  const [isOpen, setIsOpen] = useState(false);
  
  // Use the new combined search that fetches both local and Spotify results
  const {isFetching, data} = useCombinedSearch({
    loader: 'search',
    query,
  });

  // Extract Spotify results from combined response
  // Defensive resolution: spotify_* may not exist on type, so cast or fallback to empty array
  const spotifyArtists =
    (data?.results && 'spotify_artists' in data.results
      ? (data.results as any).spotify_artists?.data
      : []) || [];
  const spotifyTracks =
    (data?.results && 'spotify_tracks' in data.results
      ? (data.results as any).spotify_tracks?.data
      : []) || [];
  const spotifyAlbums =
    (data?.results && 'spotify_albums' in data.results
      ? (data.results as any).spotify_albums?.data
      : []) || [];
  const spotifyPlaylists =
    (data?.results && 'spotify_playlists' in data.results
      ? (data.results as any).spotify_playlists?.data
      : []) || [];



  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        const encodedQuery = encodeURIComponent(query.trim());
        if (encodedQuery) {
          setIsOpen(false);
          navigate(`/search/${encodedQuery}`);
        }
      }}
      className={clsx('flex flex-auto items-center gap-14', className)}
    >
      <button type="submit" aria-label={trans(message('Search'))}>
        <SearchIcon className="flex-shrink-0 text-muted" />
      </button>
      <ComboBox
        unstyled
        className="w-full max-w-780 flex-auto"
        offset={12}
        inputClassName="w-full outline-none bg-transparent h-42 placeholder:text-muted"
        hideEndAdornment
        inputBorder="border-none"
        isAsync
        placeholder={trans(message('Search'))}
        isLoading={isFetching}
        inputValue={query}
        onInputValueChange={setQuery}
        clearInputOnItemSelection
        blurReferenceOnItemSelection
        selectionMode="none"
        openMenuOnFocus
        floatingMaxHeight={670}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        autoFocusFirstItem={false}
      >
        {Object.entries(data?.results || {}).map(([groupName, results]) => (
          <Section key={groupName} label={<Trans message={groupName} />}>
            {results.data.map(result => {
              const key = `${groupName}-${result.id}`;
              switch (result.model_type) {
                case ARTIST_MODEL:
                  return (
                    <Item
                      key={key}
                      value={key}
                      onSelected={() => {
                        navigate(getArtistLink(result));
                      }}
                      startIcon={
                        <PlayableImage
                          model={result}
                          className="rounded-full"
                          value={key}
                        >
                          <SmallArtistImage artist={result} />
                        </PlayableImage>
                      }
                      description={<Trans message="Artist" />}
                      textLabel={result.name}
                    >
                      <DialogTrigger
                        type="popover"
                        mobileType="tray"
                        triggerOnContextMenu
                      >
                        <div>
                          <ArtistLink artist={result} />
                        </div>
                        <ArtistContextDialog artist={result} />
                      </DialogTrigger>
                    </Item>
                  );
                case ALBUM_MODEL:
                  return (
                    <Item
                      key={key}
                      value={key}
                      onSelected={() => {
                        navigate(getAlbumLink(result));
                      }}
                      startIcon={
                        <PlayableImage model={result} value={key}>
                          <AlbumImage album={result} />
                        </PlayableImage>
                      }
                      description={<ArtistLinks artists={result.artists} />}
                      textLabel={result.name}
                    >
                      <DialogTrigger
                        type="popover"
                        mobileType="tray"
                        triggerOnContextMenu
                      >
                        <div>
                          <AlbumLink album={result} />
                        </div>
                        <AlbumContextDialog album={result} />
                      </DialogTrigger>
                    </Item>
                  );
                case TRACK_MODEL:
                  return (
                    <Item
                      key={key}
                      value={key}
                      onSelected={() => {
                        navigate(getTrackLink(result));
                      }}
                      startIcon={
                        <PlayableImage model={result} value={key}>
                          <TrackImage track={result} />
                        </PlayableImage>
                      }
                      description={<ArtistLinks artists={result.artists} />}
                      textLabel={result.name}
                    >
                      <DialogTrigger
                        type="popover"
                        mobileType="tray"
                        triggerOnContextMenu
                      >
                        <div>
                          <TrackLink track={result} />
                        </div>
                        <TrackContextDialog tracks={[result]} />
                      </DialogTrigger>
                    </Item>
                  );
                case USER_MODEL:
                  return (
                    <Item
                      key={key}
                      value={key}
                      onSelected={() => {
                        navigate(getUserProfileLink(result));
                      }}
                      startIcon={
                        <UserImage className="h-48 w-48" user={result} />
                      }
                      description={
                        result.followers_count ? (
                          <Trans
                            message=":count followers"
                            values={{count: result.followers_count}}
                          />
                        ) : null
                      }
                      textLabel={result.name}
                    >
                      <UserProfileLink user={result} />
                    </Item>
                  );
                case PLAYLIST_MODEL:
                  return (
                    <Item
                      key={key}
                      value={key}
                      onSelected={() => {
                        navigate(getPlaylistLink(result));
                      }}
                      startIcon={
                        <PlayableImage model={result} value={key}>
                          <PlaylistImage playlist={result} />
                        </PlayableImage>
                      }
                      description={<PlaylistOwnerName playlist={result} />}
                      textLabel={result.name}
                    >
                      <DialogTrigger
                        type="popover"
                        mobileType="tray"
                        triggerOnContextMenu
                      >
                        <div>
                          <PlaylistLink playlist={result} />
                        </div>
                        <PlaylistContextDialog playlist={result} />
                      </DialogTrigger>
                    </Item>
                  );
              }
            })}
          </Section>
        ))}

        {/* Spotify Artists Section */}
        {spotifyArtists.length > 0 && (
            <Section
              key="spotify-artists"
              label={<Trans message="Spotify Artists" />}
            >
              {spotifyArtists.map((artist: any) => {
                const key = `spotify-artist-${artist.id}`;
                return (
                  <Item
                    key={key}
                    value={key}
                    onSelected={() => {
                      setIsOpen(false);
                      if (artist.external_url) {
                        window.open(artist.external_url, '_blank');
                      }
                    }}
                    startIcon={
                      <img
                        src={artist.image || '/default-artist.png'}
                        alt={artist.name}
                        className="h-48 w-48 rounded-full object-cover"
                      />
                    }
                    description={<Trans message="Spotify Artist" />}
                    textLabel={artist.name}
                  >
                    <div>{artist.name}</div>
                  </Item>
                );
              })}
            </Section>
          )}

        {/* Spotify Tracks Section */}
        {spotifyTracks.length > 0 && (
            <Section
              key="spotify-tracks"
              label={<Trans message="Spotify Tracks" />}
            >
              {spotifyTracks.map((track: any) => {
                const key = `spotify-track-${track.id}`;
                const artistNames = track.artists
                  .map((a: any) => a.name)
                  .join(', ');
                return (
                  <Item
                    key={key}
                    value={key}
                    onSelected={() => {
                      setIsOpen(false);
                      if (track.external_url) {
                        window.open(track.external_url, '_blank');
                      }
                    }}
                    startIcon={
                      <img
                        src={track.image || '/default-album.png'}
                        alt={track.name}
                        className="h-48 w-48 rounded object-cover"
                      />
                    }
                    description={<div>{artistNames}</div>}
                    textLabel={track.name}
                  >
                    <div>{track.name}</div>
                  </Item>
                );
              })}
            </Section>
          )}

        {/* Spotify Albums Section */}
        {spotifyAlbums.length > 0 && (
            <Section
              key="spotify-albums"
              label={<Trans message="Spotify Albums" />}
            >
              {spotifyAlbums.map((album: any) => {
                const key = `spotify-album-${album.id}`;
                const artistNames = album.artists
                  .map((a: any) => a.name)
                  .join(', ');
                return (
                  <Item
                    key={key}
                    value={key}
                    onSelected={() => {
                      setIsOpen(false);
                      if (album.external_url) {
                        window.open(album.external_url, '_blank');
                      }
                    }}
                    startIcon={
                      <img
                        src={album.image || '/default-album.png'}
                        alt={album.name}
                        className="h-48 w-48 rounded object-cover"
                      />
                    }
                    description={<div>{artistNames}</div>}
                    textLabel={album.name}
                  >
                    <div>{album.name}</div>
                  </Item>
                );
              })}
            </Section>
          )}

        {/* Spotify Playlists Section */}
        {spotifyPlaylists.length > 0 && (
            <Section
              key="spotify-playlists"
              label={<Trans message="Spotify Playlists" />}
            >
              {spotifyPlaylists.map((playlist: any) => {
                const key = `spotify-playlist-${playlist.id}`;
                return (
                  <Item
                    key={key}
                    value={key}
                    onSelected={() => {
                      setIsOpen(false);
                      if (playlist.external_url) {
                        window.open(playlist.external_url, '_blank');
                      }
                    }}
                    startIcon={
                      <img
                        src={playlist.image || '/default-playlist.png'}
                        alt={playlist.name}
                        className="h-48 w-48 rounded object-cover"
                      />
                    }
                    description={<div>{playlist.owner}</div>}
                    textLabel={playlist.name}
                  >
                    <div>{playlist.name}</div>
                  </Item>
                );
              })}
            </Section>
          )}
      </ComboBox>
    </form>
  );
}

interface PlayableImageProps {
  children: ReactElement<{size: string; className?: string}>;
  model: PlayableModel;
  className?: string;
  value: string;
}
function PlayableImage({
  children,
  model,
  className,
  value,
}: PlayableImageProps) {
  const {
    collection,
    state: {activeIndex},
  } = useListboxContext();
  const index = collection.get(value)?.index;
  const isActive = activeIndex === index;

  const queueId = queueGroupId(model);
  const isPlaying = usePlayerStore(
    s => s.isPlaying && s.originalQueue[0]?.groupId === queueId,
  );

  return (
    <div
      className={clsx(className, 'relative h-48 w-48 overflow-hidden')}
      onClick={e => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {cloneElement(children, {
        size: 'w-full h-full',
      })}
      <AnimatePresence>
        {isActive || isPlaying ? (
          <m.div
            key="play-overlay"
            {...opacityAnimation}
            transition={{duration: 0.24}}
            className="absolute inset-0 m-auto flex h-full w-full items-center justify-center bg-black/60"
          >
            <PlaybackToggleButton
              buttonType="icon"
              color="white"
              equalizerColor="white"
              track={model.model_type === TRACK_MODEL ? model : undefined}
              queueId={queueId}
            />
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
