import {useMutation} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';
import {UseFormReturn} from 'react-hook-form';
import {onFormQueryError} from '@common/errors/on-form-query-error';

export interface GenerateAIPlaylistPayload {
  name?: string;
  user_prompt: string;
  duration?: string;
  playlist_description?: string;
  public?: boolean;
  collaborative?: boolean;
  image?: string;
}

export interface AIPlaylistParameters {
  duration_minutes: number | null;
  min_bpm: number | null;
  max_bpm: number | null;
  genres: string[];
  style: string;
  energy_level: 'low' | 'medium' | 'high' | 'unspecified';
  language: string;
  other_constraints: string;
}

export interface PlaylistTrack {
  track_id: number;
  track_name: string;
  track_image: string;
  duration: number;
  tempo: number;
  artists: Array<{
    id: number;
    name: string;
    image: string;
  }>;
}

export interface GenerateAIPlaylistResponse extends BackendResponse {
  parameters: AIPlaylistParameters;
  playlist_tracks: PlaylistTrack[];
  total_tracks: number;
  total_duration: number;
  playlist_description: string;
}

export function useGenerateAIPlaylist(
  form: UseFormReturn<GenerateAIPlaylistPayload>
) {
  return useMutation({
    mutationFn: (props: GenerateAIPlaylistPayload) =>
      generateAIPlaylist(props),
    onError: r => onFormQueryError(r, form),
  });
}

async function generateAIPlaylist(
  payload: GenerateAIPlaylistPayload
): Promise<GenerateAIPlaylistResponse> {
  return apiClient
    .post('playlists/generate-ai-params', payload)
    .then(r => r.data);
}

