import {Dialog} from '@ui/overlays/dialog/dialog';
import {DialogHeader} from '@ui/overlays/dialog/dialog-header';
import {DialogBody} from '@ui/overlays/dialog/dialog-body';
import {DialogFooter} from '@ui/overlays/dialog/dialog-footer';
import {Button} from '@ui/buttons/button';
import {Trans} from '@ui/i18n/trans';
import {useDialogContext} from '@ui/overlays/dialog/dialog-context';
import {AudioFileMetadata} from '@app/web-player/playlists/requests/use-process-zip-playlist';
import {MusicNoteIcon} from '@ui/icons/material/MusicNote';

interface Props {
  audioFile: AudioFileMetadata;
}

export function AudioMetadataModal({audioFile}: Props) {
  const {close} = useDialogContext();

  const metadataRows: {label: string; value: string | number | undefined | null}[] = [
    {label: 'Filename', value: audioFile.filename},
    {label: 'Title', value: audioFile.title},
    {label: 'Artist', value: audioFile.artist},
    {label: 'Album', value: audioFile.album},
    {label: 'Album Artist', value: audioFile.album_artist},
    {label: 'Genre', value: audioFile.genre},
    {label: 'Year', value: audioFile.year},
    {label: 'Track Number', value: audioFile.track_number},
    {label: 'Duration', value: audioFile.duration_formatted},
    {label: 'Format', value: audioFile.format},
    {label: 'Codec', value: audioFile.codec},
    {label: 'Bitrate', value: audioFile.bitrate},
    {label: 'Sample Rate', value: audioFile.sample_rate},
    {label: 'Channels', value: audioFile.channels},
    {label: 'Channel Mode', value: audioFile.channel_mode},
    {label: 'File Size', value: audioFile.file_size_formatted},
    {label: 'Encoder', value: audioFile.encoder},
    {label: 'Comment', value: audioFile.comment},
  ];

  // Filter out empty values
  const filteredRows = metadataRows.filter(
    row => row.value !== null && row.value !== undefined && row.value !== ''
  );

  return (
    <Dialog size="md">
      <DialogHeader>
        <Trans message="Audio File Metadata" />
      </DialogHeader>
      <DialogBody>
        <div className="flex gap-16 mb-20">
          {/* Album art / embedded image */}
          <div className="w-100 h-100 rounded bg-alt flex-shrink-0 flex items-center justify-center overflow-hidden">
            {audioFile.embedded_image ? (
              <img
                src={audioFile.embedded_image}
                alt="Album art"
                className="w-full h-full object-cover"
              />
            ) : (
              <MusicNoteIcon className="text-muted" size="xl" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-lg truncate">{audioFile.title}</h3>
            {audioFile.artist && (
              <p className="text-muted truncate">{audioFile.artist}</p>
            )}
            {audioFile.album && (
              <p className="text-muted text-sm truncate">{audioFile.album}</p>
            )}
            {audioFile.duration_formatted && (
              <p className="text-muted text-sm mt-4">
                {audioFile.duration_formatted}
              </p>
            )}
          </div>
        </div>

        {/* Metadata table */}
        <div className="border rounded divide-y max-h-300 overflow-y-auto">
          {filteredRows.map((row, index) => (
            <div
              key={index}
              className="flex py-8 px-12 hover:bg-hover/50 transition-colors"
            >
              <span className="w-120 flex-shrink-0 text-muted text-sm">
                {row.label}
              </span>
              <span className="flex-1 text-sm break-all">{row.value}</span>
            </div>
          ))}
        </div>

        {/* Lyrics section if available */}
        {audioFile.lyrics && (
          <div className="mt-16">
            <h4 className="font-medium mb-8">
              <Trans message="Lyrics" />
            </h4>
            <div className="p-12 bg-alt rounded text-sm max-h-200 overflow-y-auto whitespace-pre-wrap">
              {audioFile.lyrics}
            </div>
          </div>
        )}

        {/* Raw metadata (collapsed by default) */}
        {audioFile.raw_metadata && (
          <details className="mt-16">
            <summary className="cursor-pointer text-sm text-muted hover:text-main">
              <Trans message="View Raw Metadata" />
            </summary>
            <pre className="mt-8 p-12 bg-alt rounded text-xs overflow-auto max-h-200">
              {JSON.stringify(audioFile.raw_metadata, null, 2)}
            </pre>
          </details>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="flat" color="primary" onClick={() => close()}>
          <Trans message="Close" />
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

