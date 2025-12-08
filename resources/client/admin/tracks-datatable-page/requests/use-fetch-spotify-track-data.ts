import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';

export interface SpotifyTrackData {
  name: string | null;
  duration: number | null;
  album_name: string | null;
  album_id: number | null;
  image: string | null;
  spotify_id: string | null;
  spotify_popularity?: number | null;
  src?: string | null;
  danceability?: number | null;
  energy?: number | null;
  speechiness?: number | null;
  acousticness?: number | null;
  instrumentalness?: number | null;
  liveness?: number | null;
  valence?: number | null;
  tempo?: number | null;
  loudness?: number | null;
}

interface Response extends BackendResponse {
  track: SpotifyTrackData;
}

export function useFetchSpotifyTrackData(
  spotifyId: string | null | undefined,
  options: {enabled?: boolean} = {},
) {
  return useQuery({
    queryKey: ['spotify-track-data', spotifyId],
    queryFn: () => fetchSpotifyTrackData(spotifyId!),
    enabled: options.enabled !== false && !!spotifyId && spotifyId.length === 22,
    retry: false,
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });
}

function fetchSpotifyTrackData(spotifyId: string): Promise<Response> {
  return apiClient
    .get<Response>(`tracks/spotify/${spotifyId}/fetch-data`)
    .then(response => response.data);
}

