import {useMutation} from '@tanstack/react-query';
import {apiClient} from '@common/http/query-client';
import {BackendResponse} from '@common/http/backend-response/backend-response';
import {toast} from '@ui/toast/toast';
import {message} from '@ui/i18n/message';

export interface AudioFileMetadata {
  id: string;
  filename: string;
  src?: string; // Audio file URL
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: string;
  track_number?: string;
  duration?: number;
  duration_formatted?: string;
  bitrate?: string;
  sample_rate?: string;
  channels?: number;
  channel_mode?: string;
  format?: string;
  codec?: string;
  file_size?: number;
  file_size_formatted?: string;
  encoder?: string;
  comment?: string;
  album_artist?: string;
  lyrics?: string;
  embedded_image?: string;
  error?: string;
  raw_metadata?: {
    audio: Record<string, unknown>;
    tags: Record<string, unknown>;
    encoding?: string;
    mime_type?: string;
  };
}

export interface ProcessZipResponse extends BackendResponse {
  playlistImage: string | null;
  audioFiles: AudioFileMetadata[];
  totalFiles: number;
}

export function useProcessZipPlaylist() {
  return useMutation({
    mutationFn: (file: File) => processZipPlaylist(file),
    onError: () => {
      toast.danger(message('Failed to process ZIP file'));
    },
  });
}

async function processZipPlaylist(file: File): Promise<ProcessZipResponse> {
  const formData = new FormData();
  formData.append('zipFile', file);

  const response = await apiClient.post('playlists/process-zip', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return response.data;
}

