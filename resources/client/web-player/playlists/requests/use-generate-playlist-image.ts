import {useMutation} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';

interface GenerateImagePayload {
  description: string;
}

interface GenerateImageResponse extends BackendResponse {
  image: {
    url: string;
    id: number;
  };
}

export function useGeneratePlaylistImage() {
  return useMutation({
    mutationFn: (payload: GenerateImagePayload) =>
      apiClient
        .post<GenerateImageResponse>('playlists/generate-image', payload)
        .then(r => r.data),
  });
}

