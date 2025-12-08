import {useMutation} from '@tanstack/react-query';
import {apiClient, queryClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';
import {toast} from '@ui/toast/toast';
import {message} from '@ui/i18n/message';
import {Playlist} from '@app/web-player/playlists/playlist';
import {AudioFileMetadata} from '@app/web-player/playlists/requests/use-process-zip-playlist';
import {UseFormReturn} from 'react-hook-form';
import {onFormQueryError} from '@common/errors/on-form-query-error';

export interface CreatePlaylistFromZipPayload {
  name: string;
  description: string;
  public?: boolean;
  collaborative?: boolean;
  image?: string | null;
  audioFiles: AudioFileMetadata[];
}

export interface CreatePlaylistFromZipResponse extends BackendResponse {
  playlist: Playlist;
  tracksCreated: number;
}

export function useCreatePlaylistFromZip(
  form: UseFormReturn<CreatePlaylistFromZipPayload>
) {
  return useMutation({
    mutationFn: (payload: CreatePlaylistFromZipPayload) =>
      createPlaylistFromZip(payload),
    onSuccess: response => {
      toast(
        message('Playlist created with :count tracks', {
          values: {count: response.tracksCreated},
        })
      );
      queryClient.invalidateQueries({queryKey: ['playlists']});
    },
    onError: r => onFormQueryError(r, form),
  });
}

async function createPlaylistFromZip(
  payload: CreatePlaylistFromZipPayload
): Promise<CreatePlaylistFromZipResponse> {
  const response = await apiClient.post('playlists/create-from-zip', payload);
  return response.data;
}

