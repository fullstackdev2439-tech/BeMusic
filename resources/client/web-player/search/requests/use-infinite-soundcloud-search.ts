import {useInfiniteQuery} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {
  SoundCloudSearchResponse,
  SoundCloudTrack,
  SoundCloudPlaylist,
  SoundCloudUser,
  SoundCloudAlbum,
} from './use-soundcloud-search';

export interface UseInfiniteSoundCloudSearchOptions {
  query: string;
  type: 'tracks' | 'playlists' | 'users' | 'albums';
  limit?: number;
}

export function useInfiniteSoundCloudSearch({
  query,
  type,
  limit = 20,
}: UseInfiniteSoundCloudSearchOptions) {
  return useInfiniteQuery({
    queryKey: ['infinite-soundcloud-search', query, type, limit],
    queryFn: async ({pageParam = 0}) => {
      try {
        const result = await searchSoundCloud({query, type, limit, offset: pageParam});
        console.log('SoundCloud search result:', {
          type,
          offset: pageParam,
          has_more: result.has_more,
          total: result.total,
        });
        return result;
      } catch (error) {
        console.error('SoundCloud search error:', error);
        throw error;
      }
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage: SoundCloudSearchResponse) => {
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

interface SearchParams extends UseInfiniteSoundCloudSearchOptions {
  offset: number;
}

async function searchSoundCloud({
  query,
  type,
  limit,
  offset,
}: SearchParams): Promise<SoundCloudSearchResponse> {
  return apiClient
    .get('soundcloud/search', {
      params: {query, type, limit, offset},
    })
    .then(r => r.data);
}

// Helper to flatten infinite query results
export function useInfiniteSoundCloudItems<
  T extends SoundCloudTrack | SoundCloudPlaylist | SoundCloudUser | SoundCloudAlbum,
>(
  query: ReturnType<typeof useInfiniteSoundCloudSearch>,
  type: 'tracks' | 'playlists' | 'users' | 'albums'
): T[] {
  if (!query.data) return [];

  return query.data.pages.flatMap(
    page => (page[type] as T[]) || []
  );
}

