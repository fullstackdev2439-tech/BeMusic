import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';

export interface SoundCloudUser {
  id: number;
  name: string;
  full_name: string | null;
  image: string | null;
  soundcloud_url: string | null;
  followers_count: number;
  track_count: number;
  description: string | null;
  city: string | null;
  country: string | null;
}

export interface SoundCloudTrack {
  id: number;
  name: string;
  image: string | null;
  soundcloud_url: string | null;
  duration_ms: number;
  playback_count: number;
  likes_count: number;
  user: {
    id: number;
    name: string;
    avatar: string | null;
  };
  genre: string | null;
  created_at: string | null;
}

export interface SoundCloudPlaylist {
  id: number;
  name: string;
  image: string | null;
  soundcloud_url: string | null;
  track_count: number;
  likes_count: number;
  user: {
    id: number;
    name: string;
    avatar: string | null;
  };
  description: string | null;
  created_at: string | null;
}

export interface SoundCloudAlbum {
  id: number;
  name: string;
  image: string | null;
  soundcloud_url: string | null;
  track_count: number;
  likes_count: number;
  user: {
    id: number;
    name: string;
    avatar: string | null;
  };
  release_date: string | null;
}

export type SoundCloudSearchResponse = BackendResponse & {
  tracks?: SoundCloudTrack[];
  playlists?: SoundCloudPlaylist[];
  users?: SoundCloudUser[];
  albums?: SoundCloudAlbum[];
  total: number;
  offset?: number;
  limit?: number;
  has_more?: boolean;
  next_href?: string;
};

export interface UseSoundCloudSearchOptions {
  query: string;
  type?: 'tracks' | 'playlists' | 'users' | 'albums';
  limit?: number;
}

export function useSoundCloudSearch({
  query,
  type = 'tracks',
  limit = 20,
}: UseSoundCloudSearchOptions) {
  return useQuery({
    queryKey: ['soundcloud-search', query, type, limit],
    queryFn: () => searchSoundCloud({query, type, limit}),
    enabled: !!query && query.trim().length > 0,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

async function searchSoundCloud({
  query,
  type,
  limit,
}: UseSoundCloudSearchOptions): Promise<SoundCloudSearchResponse> {
  return apiClient
    .get('soundcloud/search', {
      params: {query, type, limit},
    })
    .then(r => r.data);
}

