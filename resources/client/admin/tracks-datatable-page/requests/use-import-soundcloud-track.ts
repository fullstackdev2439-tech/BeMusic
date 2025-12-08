import {useMutation} from '@tanstack/react-query';
import {apiClient, queryClient} from '@common/http/query-client';
import {useTrans} from '@ui/i18n/use-trans';
import {BackendResponse} from '@common/http/backend-response/backend-response';
import {toast} from '@ui/toast/toast';
import {message} from '@ui/i18n/message';
import {showHttpErrorToast} from '@common/http/show-http-error-toast';
import {Track} from '@app/web-player/tracks/track';
import {DatatableDataQueryKey} from '@common/datatable/requests/paginated-resources';

export interface ImportSoundCloudResponse extends BackendResponse {
  track: Track;
}

export interface ImportSoundCloudTrackPayload {
  soundcloudId: string;
  importLyrics: boolean;
}

export function useImportSoundCloudTrack() {
  const {trans} = useTrans();
  return useMutation({
    mutationFn: (props: ImportSoundCloudTrackPayload) =>
      importSoundCloudTrack(props),
    onSuccess: () => {
      toast(trans(message('Track imported from SoundCloud')));
      queryClient.invalidateQueries({
        queryKey: DatatableDataQueryKey('tracks'),
      });
    },
    onError: err => showHttpErrorToast(err),
  });
}

function importSoundCloudTrack(
  payload: ImportSoundCloudTrackPayload,
): Promise<ImportSoundCloudResponse> {
  return apiClient
    .post('import-media/soundcloud', {
      soundcloudId: payload.soundcloudId,
      importLyrics: payload.importLyrics,
    })
    .then(r => r.data);
}

