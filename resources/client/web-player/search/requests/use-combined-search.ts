import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';
import {Artist} from '@app/web-player/artists/artist';
import {Track} from '@app/web-player/tracks/track';
import {Playlist} from '@app/web-player/playlists/playlist';
import {User} from '@ui/types/user';
import {Genre} from '@app/web-player/genres/genre';
import {Tag} from '@common/tags/tag';
import {Album} from '@app/web-player/albums/album';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {SimplePaginationResponse} from '@common/http/backend-response/pagination-response';

interface CombinedSearchParams {
  query?: string;
  loader: 'search' | 'searchPage';
}

export interface SpotifyArtist {
  id: string;
  name: string;
  image: string | null;
  external_url: string | null;
  followers: number;
  popularity: number;
  genres: string[];
}

export interface SpotifyTrack {
  id: string;
  name: string;
  image: string | null;
  external_url: string | null;
  artists: {name: string}[];
  album: string;
  duration_ms: number;
  popularity: number;
  preview_url: string | null;
}

export interface SpotifyAlbum {
  id: string;
  name: string;
  image: string | null;
  external_url: string | null;
  artists: {name: string}[];
  release_date: string;
  total_tracks: number;
  album_type: string;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  image: string | null;
  external_url: string | null;
  owner: string;
  description: string;
  total_tracks: number;
  public: boolean;
}

export interface ParsedSearchParams {
  original_query: string;
  keywords: string;
  bpm: {
    min: number | null;
    max: number | null;
    exact: number | null;
  };
  genre: string | null;
  energy: 'high' | 'medium' | 'low' | null;
  duration: {
    min: number | null;
    max: number | null;
  };
  year: {
    min: number | null;
    max: number | null;
  };
  mood: string | null;
  popularity: 'high' | 'medium' | 'low' | null;
}

export interface CombinedSearchResponse extends BackendResponse {
  query: string;
  loader: CombinedSearchParams['loader'];
  parsed_params: ParsedSearchParams | null;
  results: {
    artists?: SimplePaginationResponse<Artist>;
    albums?: SimplePaginationResponse<Album>;
    tracks?: SimplePaginationResponse<Track>;
    playlists?: SimplePaginationResponse<Playlist>;
    users?: SimplePaginationResponse<User>;
    genres?: SimplePaginationResponse<Genre>;
    tags?: SimplePaginationResponse<Tag>;
  };
  spotify: {
    artists: SpotifyArtist[];
    tracks: SpotifyTrack[];
    albums: SpotifyAlbum[];
    playlists: SpotifyPlaylist[];
  };
}

export function useCombinedSearch(params: CombinedSearchParams) {
  return useQuery({
    queryKey: ['combined-search', params],
    queryFn: ({signal}) => combinedSearch(params, signal),
    enabled: !!params.query,
    placeholderData: !!params.query ? keepPreviousData : undefined,
    initialData: () => {
      const data = getBootstrapData().loaders?.[params.loader];
      if (data?.query == params.query && data?.loader === params.loader) {
        return data;
      }
      return undefined;
    },
  });
}

async function combinedSearch(
  params: CombinedSearchParams,
  signal: AbortSignal,
) {
  await new Promise(resolve => setTimeout(resolve, 300));
  return apiClient
    .get<CombinedSearchResponse>(`search/combined`, {params, signal})
    .then(response => response.data);
}

