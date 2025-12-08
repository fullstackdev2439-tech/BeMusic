import {useMutation} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';
import {UseFormReturn} from 'react-hook-form';
import {onFormQueryError} from '@common/errors/on-form-query-error';
import {Playlist} from '@app/web-player/playlists/playlist';

export interface CreateAIPlaylistPayload {
  name: string;
  description?: string;
  public?: boolean;
  collaborative?: boolean;
  image?: string;
  trackIds: number[];
}

export interface CreateAIPlaylistResponse extends BackendResponse {
  playlist: Playlist;
  tracksAdded: number;
}

export function useCreateAIPlaylist(
  form: UseFormReturn<CreateAIPlaylistPayload>
) {
  return useMutation({
    mutationFn: (props: CreateAIPlaylistPayload) => createAIPlaylist(props),
    onError: r => onFormQueryError(r, form),
  });
}

async function createAIPlaylist(
  payload: CreateAIPlaylistPayload
): Promise<CreateAIPlaylistResponse> {
  return apiClient
    .post('playlists/create-ai-playlist', payload)
    .then(r => r.data);
}

