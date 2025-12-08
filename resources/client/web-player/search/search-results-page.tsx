import {
  CombinedSearchResponse,
  useCombinedSearch,
} from '@app/web-player/search/requests/use-combined-search';
import {Link, useParams} from 'react-router';
import {PageStatus} from '@common/http/page-status';
import React, {
  Fragment,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Tabs} from '@ui/tabs/tabs';
import {TabList} from '@ui/tabs/tab-list';
import {Tab} from '@ui/tabs/tab';
import {Trans} from '@ui/i18n/trans';
import {TabPanel, TabPanels} from '@ui/tabs/tab-panels';
import {Track, TRACK_MODEL} from '@app/web-player/tracks/track';
import {TrackTable} from '@app/web-player/tracks/track-table/track-table';
import {KeyboardArrowRightIcon} from '@ui/icons/material/KeyboardArrowRight';
import {ContentGrid} from '@app/web-player/playable-item/content-grid';
import {ArtistGridItem} from '@app/web-player/artists/artist-grid-item';
import {AlbumGridItem} from '@app/web-player/albums/album-grid-item';
import {PlaylistGridItem} from '@app/web-player/playlists/playlist-grid-item';
import {UserGridItem} from '@app/web-player/users/user-grid-item';
import {Artist, ARTIST_MODEL} from '@app/web-player/artists/artist';
import {Album, ALBUM_MODEL} from '@app/web-player/albums/album';
import {Playlist, PLAYLIST_MODEL} from '@app/web-player/playlists/playlist';
import {User, USER_MODEL} from '@ui/types/user';
import {IllustratedMessage} from '@ui/images/illustrated-message';
import {SearchIcon} from '@ui/icons/material/Search';
import {useSettings} from '@ui/settings/use-settings';
import {UseQueryResult} from '@tanstack/react-query';
import {TextField} from '@ui/forms/input-field/text-field/text-field';
import {useTrans} from '@ui/i18n/use-trans';
import {message} from '@ui/i18n/message';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {SimplePaginationResponse} from '@common/http/backend-response/pagination-response';
import {InfiniteScrollSentinel} from '@common/ui/infinite-scroll/infinite-scroll-sentinel';
import {useInfiniteSearchResults} from '@app/web-player/search/requests/use-infinite-search-results';
import {getScrollParent} from '@react-aria/utils';
import {useMediaQuery} from '@ui/utils/hooks/use-media-query';
import {
  useSpotifySearch,
  SpotifyArtist,
  SpotifyTrack,
  SpotifyAlbum,
  SpotifyPlaylist,
} from '@app/web-player/search/requests/use-spotify-search';
import {
  useInfiniteSpotifySearch,
  useInfiniteSpotifyItems,
} from '@app/web-player/search/requests/use-infinite-spotify-search';
import {
  useSoundCloudSearch,
  SoundCloudTrack,
  SoundCloudPlaylist,
  SoundCloudUser,
  SoundCloudAlbum,
} from '@app/web-player/search/requests/use-soundcloud-search';
import {
  useInfiniteSoundCloudSearch,
  useInfiniteSoundCloudItems,
} from '@app/web-player/search/requests/use-infinite-soundcloud-search';
import {ProgressCircle} from '@ui/progress/progress-circle';
import {MusicNoteIcon} from '@ui/icons/material/MusicNote';

export function SearchResultsPage() {
  const {searchQuery} = useParams();
  const query = useCombinedSearch({
    loader: 'searchPage',
    query: searchQuery,
  }) as UseQueryResult<CombinedSearchResponse>;

  return (
    <div className="container min-w-full min-h-full">
      <MobileSearchBar />
      <PageContent query={query} />
    </div>
  );
}

function MobileSearchBar() {
  const {searchQuery = ''} = useParams();
  const navigate = useNavigate();
  const {trans} = useTrans();
  const isMobile = useMediaQuery('(max-width: 1024px)');

  if (!isMobile) {
    return null;
  }

  return (
    <TextField
      defaultValue={searchQuery}
      onChange={e => {
        navigate(`/search/${e.target.value}`, {replace: true});
      }}
      autoFocus
      className="w-full"
      size="lg"
      placeholder={trans(message('Search...'))}
    />
  );
}

interface PageContentProps {
  query: UseQueryResult<CombinedSearchResponse>;
}
function PageContent({query}: PageContentProps) {
  const {branding} = useSettings();

  if (query.data) {
    return <SearchResults results={query.data?.results} />;
  }

  if (query.fetchStatus === 'idle') {
    return (
      <IllustratedMessage
        className="mt-40"
        image={<SearchIcon size="xl" />}
        imageHeight="h-auto"
        imageMargin="mb-12"
        title={
          <Trans
            message="Search :siteName"
            values={{siteName: branding.site_name}}
          />
        }
        description={
          <Trans message="Find songs, artists, albums, playlists and more." />
        }
      />
    );
  }

  return (
    <PageStatus
      query={query}
      loaderIsScreen={false}
      loaderClassName="absolute inset-0 m-auto"
    />
  );
}

interface SearchResultsProps {
  results: CombinedSearchResponse['results'];
}
function SearchResults({results}: SearchResultsProps) {
  const {tabName = 'all', searchQuery} = useParams();
  const tabNames = useMemo(() => {
    const names = ['tracks', 'artists', 'albums', 'playlists'].filter(
      tabName =>
        results[tabName as keyof CombinedSearchResponse['results']]?.data.length,
    );
    // Add spotify and soundcloud tabs
    const allNames = [
      'all',
      ...names,
      'spotify-artists',
      'spotify-tracks',
      'spotify-albums',
      'spotify-playlists',
      'soundcloud-tracks',
      'soundcloud-playlists',
      'soundcloud-users',
      'soundcloud-albums',
    ];
    // Add users tab if there are results
    if (results.users?.data.length) {
      allNames.push('users');
    }
    return allNames;
  }, [results]);

  const tabIndex = tabNames.indexOf(tabName as any);

  const [selectedTab, setSelectedTab] = useState(tabIndex > -1 ? tabIndex : 0);

  // change tab when url changes
  useEffect(() => {
    if (tabIndex !== selectedTab) {
      setSelectedTab(tabIndex);
    }
  }, [tabIndex, selectedTab]);

  const tabLink = (tabName?: string) => {
    let base = `/search/${searchQuery}`;
    if (tabName) {
      base += `/${tabName}`;
    }
    return base;
  };

  const haveResults = Object.entries(results).some(([, r]) => r?.data.length);

  if (!haveResults) {
    return (
      <IllustratedMessage
        className="mt-40"
        image={<SearchIcon size="xl" />}
        imageHeight="h-auto"
        title={
          <Trans
            message="Not results for “:query“"
            values={{query: searchQuery}}
          />
        }
        description={<Trans message="Please try a different search query" />}
      />
    );
  }

  return (
    <Tabs selectedTab={selectedTab} onTabChange={setSelectedTab}>
      <TabList>
        <Tab elementType={Link} to={tabLink()}>
          <Trans message="Top results" />
        </Tab>
        {results.tracks?.data.length ? (
          <Tab elementType={Link} to={tabLink('tracks')}>
            <Trans message="Tracks" />
          </Tab>
        ) : null}
        {results.artists?.data.length ? (
          <Tab elementType={Link} to={tabLink('artists')}>
            <Trans message="Artists" />
          </Tab>
        ) : null}
        {results.albums?.data.length ? (
          <Tab elementType={Link} to={tabLink('albums')}>
            <Trans message="Albums" />
          </Tab>
        ) : null}
        {results.playlists?.data.length ? (
          <Tab elementType={Link} to={tabLink('playlists')}>
            <Trans message="Playlists" />
          </Tab>
        ) : null}
        <Tab elementType={Link} to={tabLink('spotify-artists')}>
          <Trans message="Spotify Artists" />
        </Tab>
        <Tab elementType={Link} to={tabLink('spotify-tracks')}>
          <Trans message="Spotify Tracks" />
        </Tab>
        <Tab elementType={Link} to={tabLink('spotify-albums')}>
          <Trans message="Spotify Albums" />
        </Tab>
        <Tab elementType={Link} to={tabLink('spotify-playlists')}>
          <Trans message="Spotify Playlists" />
        </Tab>
        <Tab elementType={Link} to={tabLink('soundcloud-tracks')}>
          <Trans message="SoundCloud Tracks" />
        </Tab>
        <Tab elementType={Link} to={tabLink('soundcloud-playlists')}>
          <Trans message="SoundCloud Playlists" />
        </Tab>
        <Tab elementType={Link} to={tabLink('soundcloud-users')}>
          <Trans message="SoundCloud Users" />
        </Tab>
        <Tab elementType={Link} to={tabLink('soundcloud-albums')}>
          <Trans message="SoundCloud Albums" />
        </Tab>
        {results.users?.data.length ? (
          <Tab elementType={Link} to={tabLink('users')}>
            <Trans message="Profiles" />
          </Tab>
        ) : null}
      </TabList>
      <TabPanels className="pt-8">
        <TabPanel>
          <TopResultsPanel results={results} />
        </TabPanel>
        {results.tracks?.data.length ? (
          <TabPanel>
            <PaginatedTrackResults data={results.tracks!} />
          </TabPanel>
        ) : null}
        {results.artists?.data.length ? (
          <TabPanel>
            <PaginatedArtistResults data={results.artists!} />
          </TabPanel>
        ) : null}
        {results.albums?.data.length ? (
          <TabPanel>
            <PaginatedAlbumResults data={results.albums!} />
          </TabPanel>
        ) : null}
        {results.playlists?.data.length ? (
          <TabPanel>
            <PaginatedPlaylistResults data={results.playlists!} />
          </TabPanel>
        ) : null}
        <TabPanel>
          <SpotifyArtistsPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SpotifyTracksPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SpotifyAlbumsPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SpotifyPlaylistsPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SoundCloudTracksPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SoundCloudPlaylistsPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SoundCloudUsersPanel searchQuery={searchQuery} />
        </TabPanel>
        <TabPanel>
          <SoundCloudAlbumsPanel searchQuery={searchQuery} />
        </TabPanel>
        {results.users?.data.length ? (
          <TabPanel>
            <PaginatedProfileResults data={results.users!} />
          </TabPanel>
        ) : null}
      </TabPanels>
    </Tabs>
  );
}

function TopResultsPanel({
  results: {artists, albums, tracks, playlists, users},
}: SearchResultsProps) {
  const {searchQuery} = useParams();

  return (
    <Fragment>
      {tracks?.data.length ? (
        <TrackResults data={tracks.data.slice(0, 5)} showMore />
      ) : null}
      {artists?.data.length ? (
        <ArtistResults data={artists.data.slice(0, 5)} showMore />
      ) : null}
      {albums?.data.length ? (
        <AlbumResults data={albums.data.slice(0, 5)} showMore />
      ) : null}
      {playlists?.data.length ? (
        <PlaylistResults data={playlists.data.slice(0, 5)} showMore />
      ) : null}
      {users?.data.length ? (
        <ProfileResults data={users.data.slice(0, 5)} showMore />
      ) : null}

      {/* Spotify Results */}
      <SpotifyTopResults searchQuery={searchQuery || ''} />

      {/* SoundCloud Results */}
      <SoundCloudTopResults searchQuery={searchQuery || ''} />
    </Fragment>
  );
}

interface ResultPanelProps<T> {
  data: T[];
  showMore?: boolean;
  children?: ReactNode;
}

interface PaginatedResultPanelProps<T> {
  data: SimplePaginationResponse<T>;
  showMore?: boolean;
}

function TrackResults({data, showMore, children}: ResultPanelProps<Track>) {
  return (
    <div className="py-24">
      <PanelTitle to={showMore ? 'tracks' : undefined}>
        <Trans message="Tracks" />
      </PanelTitle>
      <TrackTable tracks={data} />
      {children}
    </div>
  );
}

function PaginatedTrackResults({
  data,
  showMore,
}: PaginatedResultPanelProps<Track>) {
  const query = useInfiniteSearchResults<Track>(TRACK_MODEL, data);
  return (
    <TrackResults data={query.items} showMore={showMore}>
      <InfiniteScrollSentinel query={query} />
    </TrackResults>
  );
}

function PaginatedArtistResults({
  data,
  showMore,
}: PaginatedResultPanelProps<Artist>) {
  const query = useInfiniteSearchResults<Artist>(ARTIST_MODEL, data);
  return (
    <ArtistResults data={query.items} showMore={showMore}>
      <InfiniteScrollSentinel query={query} />
    </ArtistResults>
  );
}

function ArtistResults({data, showMore, children}: ResultPanelProps<Artist>) {
  return (
    <div className="py-24">
      <PanelTitle to={showMore ? 'artists' : undefined}>
        <Trans message="Artists" />
      </PanelTitle>
      <ContentGrid>
        {data.map(artist => (
          <ArtistGridItem key={artist.id} artist={artist} />
        ))}
      </ContentGrid>
      {children}
    </div>
  );
}

function AlbumResults({data, showMore, children}: ResultPanelProps<Album>) {
  return (
    <div className="py-24">
      <PanelTitle to={showMore ? 'albums' : undefined}>
        <Trans message="Albums" />
      </PanelTitle>
      <ContentGrid>
        {data.map(album => (
          <AlbumGridItem key={album.id} album={album} />
        ))}
      </ContentGrid>
      {children}
    </div>
  );
}

function PaginatedAlbumResults({
  data,
  showMore,
}: PaginatedResultPanelProps<Album>) {
  const query = useInfiniteSearchResults<Album>(ALBUM_MODEL, data);
  return (
    <AlbumResults data={query.items} showMore={showMore}>
      <InfiniteScrollSentinel query={query} />
    </AlbumResults>
  );
}

function PlaylistResults({
  data,
  showMore,
  children,
}: ResultPanelProps<Playlist>) {
  return (
    <div className="py-24">
      <PanelTitle to={showMore ? 'playlists' : undefined}>
        <Trans message="Playlists" />
      </PanelTitle>
      <ContentGrid>
        {data.map(playlist => (
          <PlaylistGridItem key={playlist.id} playlist={playlist} />
        ))}
      </ContentGrid>
      {children}
    </div>
  );
}

function PaginatedPlaylistResults({
  data,
  showMore,
}: PaginatedResultPanelProps<Playlist>) {
  const query = useInfiniteSearchResults<Playlist>(PLAYLIST_MODEL, data);
  return (
    <PlaylistResults data={query.items} showMore={showMore}>
      <InfiniteScrollSentinel query={query} />
    </PlaylistResults>
  );
}

function ProfileResults({data, showMore, children}: ResultPanelProps<User>) {
  return (
    <div className="py-24">
      <PanelTitle to={showMore ? 'users' : undefined}>
        <Trans message="Profiles" />
      </PanelTitle>
      <ContentGrid>
        {data.map(user => (
          <UserGridItem key={user.id} user={user} />
        ))}
      </ContentGrid>
      {children}
    </div>
  );
}

function PaginatedProfileResults({
  data,
  showMore,
}: PaginatedResultPanelProps<User>) {
  const query = useInfiniteSearchResults<User>(USER_MODEL, data);
  return (
    <ProfileResults data={query.items} showMore={showMore}>
      <InfiniteScrollSentinel query={query} />
    </ProfileResults>
  );
}

interface PanelTitleProps {
  children: ReactNode;
  to?: string;
}
function PanelTitle({children, to}: PanelTitleProps) {
  const ref = useRef<HTMLHeadingElement>(null!);
  return (
    <h2 className="mb-24 w-max text-2xl font-medium" ref={ref}>
      {to ? (
        <Link
          to={to}
          className="flex items-center gap-2 hover:text-primary"
          onClick={() => {
            const scrollParent = getScrollParent(ref.current);
            if (scrollParent) {
              scrollParent.scrollTo({top: 0});
            }
          }}
        >
          {children}
          <KeyboardArrowRightIcon className="mt-4" />
        </Link>
      ) : (
        children
      )}
    </h2>
  );
}

// Spotify Top Results Component
interface SpotifyTopResultsProps {
  searchQuery: string;
}
function SpotifyTopResults({searchQuery}: SpotifyTopResultsProps) {
  const artistsQuery = useSpotifySearch({query: searchQuery, type: 'artist', limit: 5});
  const tracksQuery = useSpotifySearch({query: searchQuery, type: 'track', limit: 5});
  const albumsQuery = useSpotifySearch({query: searchQuery, type: 'album', limit: 5});
  const playlistsQuery = useSpotifySearch({query: searchQuery, type: 'playlist', limit: 5});

  const isLoading =
    artistsQuery.isLoading ||
    tracksQuery.isLoading ||
    albumsQuery.isLoading ||
    playlistsQuery.isLoading;

  if (isLoading) {
    return null; // Don't show loading for top results
  }

  const hasAnyResults =
    (artistsQuery.data?.artists?.length ?? 0) > 0 ||
    (tracksQuery.data?.tracks?.length ?? 0) > 0 ||
    (albumsQuery.data?.albums?.length ?? 0) > 0 ||
    (playlistsQuery.data?.playlists?.length ?? 0) > 0;

  if (!hasAnyResults) {
    return null;
  }

  return (
    <Fragment>
      {artistsQuery.data?.artists && artistsQuery.data.artists.length > 0 && (
        <div className="py-24">
          <PanelTitle to="spotify-artists">
            <Trans message="Spotify Artists" />
          </PanelTitle>
          <ContentGrid>
            {artistsQuery.data.artists.map(artist => (
              <SpotifyArtistGridItem key={artist.id} artist={artist} />
            ))}
          </ContentGrid>
        </div>
      )}
      {tracksQuery.data?.tracks && tracksQuery.data.tracks.length > 0 && (
        <div className="py-24">
          <PanelTitle to="spotify-tracks">
            <Trans message="Spotify Tracks" />
          </PanelTitle>
          <ContentGrid>
            {tracksQuery.data.tracks.map(track => (
              <SpotifyTrackGridItem key={track.id} track={track} />
            ))}
          </ContentGrid>
        </div>
      )}
      {albumsQuery.data?.albums && albumsQuery.data.albums.length > 0 && (
        <div className="py-24">
          <PanelTitle to="spotify-albums">
            <Trans message="Spotify Albums" />
          </PanelTitle>
          <ContentGrid>
            {albumsQuery.data.albums.map(album => (
              <SpotifyAlbumGridItem key={album.id} album={album} />
            ))}
          </ContentGrid>
        </div>
      )}
      {playlistsQuery.data?.playlists && playlistsQuery.data.playlists.length > 0 && (
        <div className="py-24">
          <PanelTitle to="spotify-playlists">
            <Trans message="Spotify Playlists" />
          </PanelTitle>
          <ContentGrid>
            {playlistsQuery.data.playlists.map(playlist => (
              <SpotifyPlaylistGridItem key={playlist.id} playlist={playlist} />
            ))}
          </ContentGrid>
        </div>
      )}
    </Fragment>
  );
}

// Spotify Panels
interface SpotifyPanelProps {
  searchQuery?: string;
}

// Spotify Artists Panel
function SpotifyArtistsPanel({searchQuery}: SpotifyPanelProps) {
  const query = useInfiniteSpotifySearch({
    query: searchQuery || '',
    type: 'artist',
    limit: 20,
  });

  const artists = useInfiniteSpotifyItems<SpotifyArtist>(query, 'artists');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading Spotify artists" />
      </div>
    );
  }

  if (query.isError) {
    console.error('Spotify artists query error:', query.error);
    return <SpotifyErrorState title="Spotify Artists" />;
  }

  if (artists.length === 0) {
    return <SpotifyEmptyState title="Spotify Artists" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="Spotify Artists" />
      </h2>
      <ContentGrid>
        {artists.map(artist => (
          <SpotifyArtistGridItem key={artist.id} artist={artist} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// Spotify Tracks Panel
function SpotifyTracksPanel({searchQuery}: SpotifyPanelProps) {
  const query = useInfiniteSpotifySearch({
    query: searchQuery || '',
    type: 'track',
    limit: 20,
  });

  const tracks = useInfiniteSpotifyItems<SpotifyTrack>(query, 'tracks');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading Spotify tracks" />
      </div>
    );
  }

  if (query.isError) {
    console.error('Spotify tracks query error:', query.error);
    return <SpotifyErrorState title="Spotify Tracks" />;
  }

  if (tracks.length === 0) {
    return <SpotifyEmptyState title="Spotify Tracks" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="Spotify Tracks" />
      </h2>
      <ContentGrid>
        {tracks.map(track => (
          <SpotifyTrackGridItem key={track.id} track={track} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// Spotify Albums Panel
function SpotifyAlbumsPanel({searchQuery}: SpotifyPanelProps) {
  const query = useInfiniteSpotifySearch({
    query: searchQuery || '',
    type: 'album',
    limit: 20,
  });

  const albums = useInfiniteSpotifyItems<SpotifyAlbum>(query, 'albums');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading Spotify albums" />
      </div>
    );
  }

  if (query.isError) {
    console.error('Spotify albums query error:', query.error);
    return <SpotifyErrorState title="Spotify Albums" />;
  }

  if (albums.length === 0) {
    return <SpotifyEmptyState title="Spotify Albums" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="Spotify Albums" />
      </h2>
      <ContentGrid>
        {albums.map(album => (
          <SpotifyAlbumGridItem key={album.id} album={album} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// Spotify Playlists Panel
function SpotifyPlaylistsPanel({searchQuery}: SpotifyPanelProps) {
  const query = useInfiniteSpotifySearch({
    query: searchQuery || '',
    type: 'playlist',
    limit: 20,
  });

  const playlists = useInfiniteSpotifyItems<SpotifyPlaylist>(query, 'playlists');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading Spotify playlists" />
      </div>
    );
  }

  if (query.isError) {
    console.error('Spotify playlists query error:', query.error);
    return <SpotifyErrorState title="Spotify Playlists" />;
  }

  if (playlists.length === 0) {
    return <SpotifyEmptyState title="Spotify Playlists" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="Spotify Playlists" />
      </h2>
      <ContentGrid>
        {playlists.map(playlist => (
          <SpotifyPlaylistGridItem key={playlist.id} playlist={playlist} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// Shared components
interface SpotifyErrorStateProps {
  title: string;
}
function SpotifyErrorState({title}: SpotifyErrorStateProps) {
  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message={title} />
      </h2>
      <div className="flex items-center justify-center min-h-200 text-center">
        <div className="text-muted">
          <Trans message="Failed to load Spotify results. Please try again." />
        </div>
      </div>
    </div>
  );
}

interface SpotifyEmptyStateProps {
  title: string;
  searchQuery?: string;
}
function SpotifyEmptyState({title, searchQuery}: SpotifyEmptyStateProps) {
  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message={title} />
      </h2>
      <div className="flex items-center justify-center min-h-200 text-center">
        <div className="text-muted">
          <Trans
            message='No results found for ":query"'
            values={{query: searchQuery}}
          />
        </div>
      </div>
    </div>
  );
}

// Grid Item Components
interface SpotifyArtistGridItemProps {
  artist: SpotifyArtist;
}
function SpotifyArtistGridItem({artist}: SpotifyArtistGridItemProps) {
  const handleClick = () => {
    if (artist.spotify_url) {
      window.open(artist.spotify_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded-full bg-alt">
        {artist.image ? (
          <img
            src={artist.image}
            alt={artist.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <div className="text-4xl text-muted">
              {artist.name.charAt(0).toUpperCase()}
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {artist.name}
        </div>
        <div className="flex items-center gap-8 text-xs text-muted">
          {artist.genres.length > 0 && (
            <span className="truncate capitalize">{artist.genres[0]}</span>
          )}
          {artist.followers > 0 && (
            <span>
              {new Intl.NumberFormat('en', {notation: 'compact'}).format(
                artist.followers
              )}{' '}
              followers
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface SpotifyTrackGridItemProps {
  track: SpotifyTrack;
}
function SpotifyTrackGridItem({track}: SpotifyTrackGridItemProps) {
  const handleClick = () => {
    if (track.spotify_url) {
      window.open(track.spotify_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded bg-alt">
        {track.image ? (
          <img
            src={track.image}
            alt={track.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <MusicNoteIcon className="text-4xl text-muted" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {track.name}
        </div>
        <div className="truncate text-xs text-muted">
          {track.artists.join(', ')}
        </div>
      </div>
    </div>
  );
}

interface SpotifyAlbumGridItemProps {
  album: SpotifyAlbum;
}
function SpotifyAlbumGridItem({album}: SpotifyAlbumGridItemProps) {
  const handleClick = () => {
    if (album.spotify_url) {
      window.open(album.spotify_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded bg-alt">
        {album.image ? (
          <img
            src={album.image}
            alt={album.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <MusicNoteIcon className="text-4xl text-muted" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {album.name}
        </div>
        <div className="truncate text-xs text-muted">
          {album.artists.join(', ')}
        </div>
      </div>
    </div>
  );
}

interface SpotifyPlaylistGridItemProps {
  playlist: SpotifyPlaylist;
}
function SpotifyPlaylistGridItem({playlist}: SpotifyPlaylistGridItemProps) {
  const handleClick = () => {
    if (playlist.spotify_url) {
      window.open(playlist.spotify_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded bg-alt">
        {playlist.image ? (
          <img
            src={playlist.image}
            alt={playlist.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <MusicNoteIcon className="text-4xl text-muted" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {playlist.name}
        </div>
        <div className="truncate text-xs text-muted">
          {playlist.owner} • {playlist.total_tracks} tracks
        </div>
      </div>
    </div>
  );
}

// ===== SOUNDCLOUD COMPONENTS =====

// SoundCloud Top Results Component
interface SoundCloudTopResultsProps {
  searchQuery: string;
}
function SoundCloudTopResults({searchQuery}: SoundCloudTopResultsProps) {
  const tracksQuery = useSoundCloudSearch({query: searchQuery, type: 'tracks', limit: 5});
  const playlistsQuery = useSoundCloudSearch({query: searchQuery, type: 'playlists', limit: 5});
  const usersQuery = useSoundCloudSearch({query: searchQuery, type: 'users', limit: 5});
  const albumsQuery = useSoundCloudSearch({query: searchQuery, type: 'albums', limit: 5});

  const isLoading =
    tracksQuery.isLoading ||
    playlistsQuery.isLoading ||
    usersQuery.isLoading ||
    albumsQuery.isLoading;

  if (isLoading) {
    return null; // Don't show loading for top results
  }

  const hasAnyResults =
    (tracksQuery.data?.tracks?.length ?? 0) > 0 ||
    (playlistsQuery.data?.playlists?.length ?? 0) > 0 ||
    (usersQuery.data?.users?.length ?? 0) > 0 ||
    (albumsQuery.data?.albums?.length ?? 0) > 0;

  if (!hasAnyResults) {
    return null;
  }

  return (
    <Fragment>
      {tracksQuery.data?.tracks && tracksQuery.data.tracks.length > 0 && (
        <div className="py-24">
          <PanelTitle to="soundcloud-tracks">
            <Trans message="SoundCloud Tracks" />
          </PanelTitle>
          <ContentGrid>
            {tracksQuery.data.tracks.map(track => (
              <SoundCloudTrackGridItem key={track.id} track={track} />
            ))}
          </ContentGrid>
        </div>
      )}
      {playlistsQuery.data?.playlists && playlistsQuery.data.playlists.length > 0 && (
        <div className="py-24">
          <PanelTitle to="soundcloud-playlists">
            <Trans message="SoundCloud Playlists" />
          </PanelTitle>
          <ContentGrid>
            {playlistsQuery.data.playlists.map(playlist => (
              <SoundCloudPlaylistGridItem key={playlist.id} playlist={playlist} />
            ))}
          </ContentGrid>
        </div>
      )}
      {usersQuery.data?.users && usersQuery.data.users.length > 0 && (
        <div className="py-24">
          <PanelTitle to="soundcloud-users">
            <Trans message="SoundCloud Users" />
          </PanelTitle>
          <ContentGrid>
            {usersQuery.data.users.map(user => (
              <SoundCloudUserGridItem key={user.id} user={user} />
            ))}
          </ContentGrid>
        </div>
      )}
      {albumsQuery.data?.albums && albumsQuery.data.albums.length > 0 && (
        <div className="py-24">
          <PanelTitle to="soundcloud-albums">
            <Trans message="SoundCloud Albums" />
          </PanelTitle>
          <ContentGrid>
            {albumsQuery.data.albums.map(album => (
              <SoundCloudAlbumGridItem key={album.id} album={album} />
            ))}
          </ContentGrid>
        </div>
      )}
    </Fragment>
  );
}

// SoundCloud Panels
interface SoundCloudPanelProps {
  searchQuery?: string;
}

// SoundCloud Tracks Panel
function SoundCloudTracksPanel({searchQuery}: SoundCloudPanelProps) {
  const query = useInfiniteSoundCloudSearch({
    query: searchQuery || '',
    type: 'tracks',
    limit: 20,
  });

  const tracks = useInfiniteSoundCloudItems<SoundCloudTrack>(query, 'tracks');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading SoundCloud tracks" />
      </div>
    );
  }

  if (query.isError) {
    console.error('SoundCloud tracks query error:', query.error);
    return <SoundCloudErrorState title="SoundCloud Tracks" />;
  }

  if (tracks.length === 0) {
    return <SoundCloudEmptyState title="SoundCloud Tracks" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="SoundCloud Tracks" />
      </h2>
      <ContentGrid>
        {tracks.map(track => (
          <SoundCloudTrackGridItem key={track.id} track={track} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// SoundCloud Playlists Panel
function SoundCloudPlaylistsPanel({searchQuery}: SoundCloudPanelProps) {
  const query = useInfiniteSoundCloudSearch({
    query: searchQuery || '',
    type: 'playlists',
    limit: 20,
  });

  const playlists = useInfiniteSoundCloudItems<SoundCloudPlaylist>(query, 'playlists');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading SoundCloud playlists" />
      </div>
    );
  }

  if (query.isError) {
    console.error('SoundCloud playlists query error:', query.error);
    return <SoundCloudErrorState title="SoundCloud Playlists" />;
  }

  if (playlists.length === 0) {
    return <SoundCloudEmptyState title="SoundCloud Playlists" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="SoundCloud Playlists" />
      </h2>
      <ContentGrid>
        {playlists.map(playlist => (
          <SoundCloudPlaylistGridItem key={playlist.id} playlist={playlist} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// SoundCloud Users Panel
function SoundCloudUsersPanel({searchQuery}: SoundCloudPanelProps) {
  const query = useInfiniteSoundCloudSearch({
    query: searchQuery || '',
    type: 'users',
    limit: 20,
  });

  const users = useInfiniteSoundCloudItems<SoundCloudUser>(query, 'users');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading SoundCloud users" />
      </div>
    );
  }

  if (query.isError) {
    console.error('SoundCloud users query error:', query.error);
    return <SoundCloudErrorState title="SoundCloud Users" />;
  }

  if (users.length === 0) {
    return <SoundCloudEmptyState title="SoundCloud Users" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="SoundCloud Users" />
      </h2>
      <ContentGrid>
        {users.map(user => (
          <SoundCloudUserGridItem key={user.id} user={user} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// SoundCloud Albums Panel
function SoundCloudAlbumsPanel({searchQuery}: SoundCloudPanelProps) {
  const query = useInfiniteSoundCloudSearch({
    query: searchQuery || '',
    type: 'albums',
    limit: 20,
  });

  const albums = useInfiniteSoundCloudItems<SoundCloudAlbum>(query, 'albums');

  if (query.isPending && !query.isFetchingNextPage) {
    return (
      <div className="flex items-center justify-center min-h-400">
        <ProgressCircle isIndeterminate aria-label="Loading SoundCloud albums" />
      </div>
    );
  }

  if (query.isError) {
    console.error('SoundCloud albums query error:', query.error);
    return <SoundCloudErrorState title="SoundCloud Albums" />;
  }

  if (albums.length === 0) {
    return <SoundCloudEmptyState title="SoundCloud Albums" searchQuery={searchQuery} />;
  }

  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message="SoundCloud Albums" />
      </h2>
      <ContentGrid>
        {albums.map(album => (
          <SoundCloudAlbumGridItem key={album.id} album={album} />
        ))}
      </ContentGrid>
      <InfiniteScrollSentinel query={query} />
    </div>
  );
}

// SoundCloud Shared Components
interface SoundCloudErrorStateProps {
  title: string;
}
function SoundCloudErrorState({title}: SoundCloudErrorStateProps) {
  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message={title} />
      </h2>
      <div className="flex items-center justify-center min-h-200 text-center">
        <div className="text-muted">
          <Trans message="Failed to load SoundCloud results. Please try again." />
        </div>
      </div>
    </div>
  );
}

interface SoundCloudEmptyStateProps {
  title: string;
  searchQuery?: string;
}
function SoundCloudEmptyState({title, searchQuery}: SoundCloudEmptyStateProps) {
  return (
    <div className="py-24">
      <h2 className="mb-24 text-2xl font-medium">
        <Trans message={title} />
      </h2>
      <div className="flex items-center justify-center min-h-200 text-center">
        <div className="text-muted">
          <Trans
            message='No results found for ":query"'
            values={{query: searchQuery}}
          />
        </div>
      </div>
    </div>
  );
}

// SoundCloud Grid Item Components
interface SoundCloudTrackGridItemProps {
  track: SoundCloudTrack;
}
function SoundCloudTrackGridItem({track}: SoundCloudTrackGridItemProps) {
  const handleClick = () => {
    if (track.soundcloud_url) {
      window.open(track.soundcloud_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded bg-alt">
        {track.image ? (
          <img
            src={track.image}
            alt={track.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <MusicNoteIcon className="text-4xl text-muted" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
        {/* SoundCloud badge */}
        <div className="absolute bottom-8 right-8 rounded bg-[#ff5500] px-6 py-2 text-xs font-medium text-white">
          SC
        </div>
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {track.name}
        </div>
        <div className="truncate text-xs text-muted">
          {track.user.name}
        </div>
        <div className="flex items-center gap-8 text-xs text-muted mt-4">
          {track.playback_count > 0 && (
            <span>
              {new Intl.NumberFormat('en', {notation: 'compact'}).format(
                track.playback_count
              )}{' '}
              plays
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface SoundCloudPlaylistGridItemProps {
  playlist: SoundCloudPlaylist;
}
function SoundCloudPlaylistGridItem({playlist}: SoundCloudPlaylistGridItemProps) {
  const handleClick = () => {
    if (playlist.soundcloud_url) {
      window.open(playlist.soundcloud_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded bg-alt">
        {playlist.image ? (
          <img
            src={playlist.image}
            alt={playlist.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <MusicNoteIcon className="text-4xl text-muted" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
        {/* SoundCloud badge */}
        <div className="absolute bottom-8 right-8 rounded bg-[#ff5500] px-6 py-2 text-xs font-medium text-white">
          SC
        </div>
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {playlist.name}
        </div>
        <div className="truncate text-xs text-muted">
          {playlist.user.name} • {playlist.track_count} tracks
        </div>
      </div>
    </div>
  );
}

interface SoundCloudUserGridItemProps {
  user: SoundCloudUser;
}
function SoundCloudUserGridItem({user}: SoundCloudUserGridItemProps) {
  const handleClick = () => {
    if (user.soundcloud_url) {
      window.open(user.soundcloud_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded-full bg-alt">
        {user.image ? (
          <img
            src={user.image}
            alt={user.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <div className="text-4xl text-muted">
              {user.name.charAt(0).toUpperCase()}
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
        {/* SoundCloud badge */}
        <div className="absolute bottom-8 right-8 rounded bg-[#ff5500] px-6 py-2 text-xs font-medium text-white">
          SC
        </div>
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {user.name}
        </div>
        <div className="flex items-center gap-8 text-xs text-muted">
          {user.track_count > 0 && (
            <span>{user.track_count} tracks</span>
          )}
          {user.followers_count > 0 && (
            <span>
              {new Intl.NumberFormat('en', {notation: 'compact'}).format(
                user.followers_count
              )}{' '}
              followers
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface SoundCloudAlbumGridItemProps {
  album: SoundCloudAlbum;
}
function SoundCloudAlbumGridItem({album}: SoundCloudAlbumGridItemProps) {
  const handleClick = () => {
    if (album.soundcloud_url) {
      window.open(album.soundcloud_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="group cursor-pointer"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div className="relative mb-12 aspect-square overflow-hidden rounded bg-alt">
        {album.image ? (
          <img
            src={album.image}
            alt={album.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-alt">
            <MusicNoteIcon className="text-4xl text-muted" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
        {/* SoundCloud badge */}
        <div className="absolute bottom-8 right-8 rounded bg-[#ff5500] px-6 py-2 text-xs font-medium text-white">
          SC
        </div>
      </div>
      <div className="text-sm">
        <div className="mb-4 truncate font-medium group-hover:underline">
          {album.name}
        </div>
        <div className="truncate text-xs text-muted">
          {album.user.name} • {album.track_count} tracks
        </div>
      </div>
    </div>
  );
}
