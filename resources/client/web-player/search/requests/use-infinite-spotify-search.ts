import {useInfiniteQuery} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {
  SpotifySearchResponse,
  SpotifyArtist,
  SpotifyTrack,
  SpotifyAlbum,
  SpotifyPlaylist,
} from './use-spotify-search';

export interface UseInfiniteSpotifySearchOptions {
  query: string;
  type: 'artist' | 'track' | 'album' | 'playlist';
  limit?: number;
}

export function useInfiniteSpotifySearch({
  query,
  type,
  limit = 20,
}: UseInfiniteSpotifySearchOptions) {
  return useInfiniteQuery({
    queryKey: ['infinite-spotify-search', query, type, limit],
    queryFn: async ({pageParam = 0}) => {
      try {
        const result = await searchSpotify({query, type, limit, offset: pageParam});
        console.log('Spotify search result:', {
          type,
          offset: pageParam,
          has_more: result.has_more,
          total: result.total,
        });
        return result;
      } catch (error) {
        console.error('Spotify search error:', error);
        throw error;
      }
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage: SpotifySearchResponse) => {
      console.log('Getting next page param:', {
        has_more: lastPage.has_more,
        offset: lastPage.offset,
        limit: lastPage.limit,
      });
      if (!lastPage.has_more) return undefined;
      return (lastPage.offset ?? 0) + (lastPage.limit ?? limit);
    },
    enabled: !!query && query.trim().length > 0,
    staleTime: 1000 * 60 * 5, // 5 minutes
    retry: 1,
  });
}

interface SearchParams extends UseInfiniteSpotifySearchOptions {
  offset: number;
}

async function searchSpotify({
  query,
  type,
  limit,
  offset,
}: SearchParams): Promise<SpotifySearchResponse> {
  return apiClient
    .get('spotify/search', {
      params: {query, type, limit, offset},
    })
    .then(r => r.data);
}

// Helper to flatten infinite query results
export function useInfiniteSpotifyItems<
  T extends SpotifyArtist | SpotifyTrack | SpotifyAlbum | SpotifyPlaylist,
>(
  query: ReturnType<typeof useInfiniteSpotifySearch>,
  type: 'artists' | 'tracks' | 'albums' | 'playlists'
): T[] {
  if (!query.data) return [];

  return query.data.pages.flatMap(
    page => (page[type] as T[]) || []
  );
}

