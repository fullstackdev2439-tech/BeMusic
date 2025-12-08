import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';

export interface SpotifyArtist {
  id: string;
  name: string;
  image: string | null;
  spotify_url: string | null;
  followers: number;
  popularity: number;
  genres: string[];
}

export interface SpotifyTrack {
  id: string;
  name: string;
  image: string | null;
  spotify_url: string | null;
  artists: string[];
  album: string;
  duration_ms: number;
  popularity: number;
  preview_url: string | null;
}

export interface SpotifyAlbum {
  id: string;
  name: string;
  image: string | null;
  spotify_url: string | null;
  artists: string[];
  release_date: string;
  total_tracks: number;
  album_type: string;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  image: string | null;
  spotify_url: string | null;
  owner: string;
  description: string;
  total_tracks: number;
  public: boolean;
}

export type SpotifySearchResponse = BackendResponse & {
  artists?: SpotifyArtist[];
  tracks?: SpotifyTrack[];
  albums?: SpotifyAlbum[];
  playlists?: SpotifyPlaylist[];
  total: number;
  offset?: number;
  limit?: number;
  has_more?: boolean;
};

export interface UseSpotifySearchOptions {
  query: string;
  type?: 'artist' | 'track' | 'album' | 'playlist';
  limit?: number;
}

export function useSpotifySearch({
  query,
  type = 'artist',
  limit = 20,
}: UseSpotifySearchOptions) {
  return useQuery({
    queryKey: ['spotify-search', query, type, limit],
    queryFn: () => searchSpotify({query, type, limit}),
    enabled: !!query && query.trim().length > 0,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

async function searchSpotify({
  query,
  type,
  limit,
}: UseSpotifySearchOptions): Promise<SpotifySearchResponse> {
  return apiClient
    .get('spotify/search', {
      params: {query, type, limit},
    })
    .then(r => r.data);
}

