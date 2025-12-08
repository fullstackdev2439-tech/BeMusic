import {FormTextField} from '@ui/forms/input-field/text-field/text-field';
import {Trans} from '@ui/i18n/trans';
import {FormSwitch} from '@ui/forms/toggle/switch';
import {useTrans} from '@ui/i18n/use-trans';
import {message} from '@ui/i18n/message';
import {Fragment, useState, useCallback, useEffect} from 'react';
import {Button} from '@ui/buttons/button';
import {IconButton} from '@ui/buttons/icon-button';
import {FileUploadIcon} from '@ui/icons/material/FileUpload';
import {VisibilityIcon} from '@ui/icons/material/Visibility';
import {MusicNoteIcon} from '@ui/icons/material/MusicNote';
import {CheckCircleIcon} from '@ui/icons/material/CheckCircle';
import {ErrorIcon} from '@ui/icons/material/Error';
import {ProgressCircle} from '@ui/progress/progress-circle';
import {useFormContext} from 'react-hook-form';
import {DialogTrigger} from '@ui/overlays/dialog/dialog-trigger';
import {AudioMetadataModal} from '@app/web-player/playlists/crupdate-dialog/audio-metadata-modal';
import {
  useProcessZipPlaylist,
  AudioFileMetadata,
} from '@app/web-player/playlists/requests/use-process-zip-playlist';
import {toast} from '@ui/toast/toast';
import {Tooltip} from '@ui/tooltip/tooltip';

interface ZipPlaylistFieldsProps {
  onAudioFilesChange?: (files: AudioFileMetadata[]) => void;
}

export function ZipPlaylistFields({onAudioFilesChange}: ZipPlaylistFieldsProps) {
  const {trans} = useTrans();
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [playlistImage, setPlaylistImage] = useState<string | null>(null);
  const [audioFiles, setAudioFiles] = useState<AudioFileMetadata[]>([]);
  const form = useFormContext();
  const processZip = useProcessZipPlaylist();

  // Notify parent when audio files change
  useEffect(() => {
    onAudioFilesChange?.(audioFiles);
  }, [audioFiles, onAudioFilesChange]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const processFile = useCallback(
    (file: File) => {
      setSelectedFile(file);
      setPlaylistImage(null);
      setAudioFiles([]);

      processZip.mutate(file, {
        onSuccess: response => {
          if (response.playlistImage) {
            setPlaylistImage(response.playlistImage);
            form.setValue('image', response.playlistImage);
          }
          setAudioFiles(response.audioFiles);
          toast(
            message('Found :count audio files', {
              values: {count: response.totalFiles},
            })
          );
        },
      });
    },
    [form, processZip]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        const file = files[0];
        if (
          file.type === 'application/zip' ||
          file.type === 'application/x-zip-compressed' ||
          file.name.endsWith('.zip')
        ) {
          processFile(file);
        }
      }
    },
    [processFile]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        processFile(files[0]);
      }
    },
    [processFile]
  );

  const removeFile = useCallback(() => {
    setSelectedFile(null);
    setPlaylistImage(null);
    setAudioFiles([]);
    form.setValue('image', null);
  }, [form]);

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDuration = (ms: number | undefined) => {
    if (!ms) return '--:--';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <Fragment>
      {/* Zip Upload Area */}
      <div
        className={`relative mb-24 border-2 border-dashed rounded-lg p-24 text-center transition-colors cursor-pointer ${
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-divider hover:border-primary/50 hover:bg-alt'
        } ${processZip.isPending ? 'pointer-events-none opacity-60' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() =>
          !processZip.isPending &&
          document.getElementById('zip-file-input')?.click()
        }
      >
        <input
          id="zip-file-input"
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          className="hidden"
          onChange={handleFileSelect}
        />

        {processZip.isPending ? (
          <div className="space-y-12">
            <ProgressCircle isIndeterminate size="md" className="mx-auto" />
            <p className="font-medium text-main">
              <Trans message="Processing ZIP file..." />
            </p>
            <p className="text-sm text-muted">
              <Trans message="Extracting and analyzing audio files" />
            </p>
          </div>
        ) : selectedFile ? (
          <div className="space-y-12">
            <div className="w-48 h-48 mx-auto rounded-full bg-positive/10 flex items-center justify-center">
              <CheckCircleIcon className="text-positive" size="lg" />
            </div>
            <div>
              <p className="font-medium text-main">{selectedFile.name}</p>
              <p className="text-sm text-muted">
                {formatFileSize(selectedFile.size)}
              </p>
            </div>
            <Button
              variant="outline"
              size="xs"
              color="danger"
              onClick={e => {
                e.stopPropagation();
                removeFile();
              }}
            >
              <Trans message="Remove file" />
            </Button>
          </div>
        ) : (
          <div className="space-y-12">
            <div className="w-64 h-64 mx-auto rounded-full bg-alt flex items-center justify-center">
              <FileUploadIcon className="text-muted" size="xl" />
            </div>
            <div>
              <p className="font-medium text-main">
                <Trans message="Drop your ZIP file here" />
              </p>
              <p className="text-sm text-muted mt-4">
                <Trans message="or click to browse" />
              </p>
            </div>
            <p className="text-xs text-muted">
              <Trans message="Supported: ZIP files containing audio tracks (MP3, WAV, FLAC, etc.)" />
            </p>
          </div>
        )}
      </div>

      {/* Playlist Info with Image */}
      <div className="gap-28 md:flex">
        {/* Playlist Image */}
        <div className="mb-24 md:mb-0 flex-shrink-0">
          <div className="w-160 h-160 rounded border-2 border-dashed border-divider flex items-center justify-center bg-alt overflow-hidden">
            {playlistImage ? (
              <img
                src={playlistImage}
                alt="Playlist cover"
                className="w-full h-full object-cover"
              />
            ) : (
              <MusicNoteIcon className="text-muted" size="xl" />
            )}
          </div>
          {playlistImage && (
            <p className="text-xs text-muted text-center mt-8">
              <Trans message="Image from ZIP" />
            </p>
          )}
        </div>

        <div className="flex-auto">
          <FormTextField
            autoFocus
            name="name"
            label={<Trans message="Name" />}
            className="mb-24"
          />
          <FormSwitch
            name="collaborative"
            description={<Trans message="Invite other users to add tracks." />}
            className="mb-24"
          >
            <Trans message="Collaborative" />
          </FormSwitch>
          <FormSwitch
            name="public"
            description={<Trans message="Everyone can see public playlists." />}
          >
            <Trans message="Public" />
          </FormSwitch>
        </div>
      </div>

      <FormTextField
        name="description"
        label={<Trans message="Description" />}
        inputElementType="textarea"
        rows={3}
        placeholder={trans(message('Give your playlist a catchy description.'))}
        className="mt-24"
      />

      {/* Audio Files List */}
      {audioFiles.length > 0 && (
        <div className="mt-24">
          <div className="flex items-center justify-between mb-12">
            <h3 className="font-medium">
              <Trans
                message="Audio Files (:count)"
                values={{count: audioFiles.length}}
              />
            </h3>
          </div>
          <div className="border rounded divide-y max-h-300 overflow-y-auto">
            {audioFiles.map((file, index) => (
              <AudioFileRow
                key={file.id}
                file={file}
                index={index}
                formatDuration={formatDuration}
              />
            ))}
          </div>
        </div>
      )}
    </Fragment>
  );
}

interface AudioFileRowProps {
  file: AudioFileMetadata;
  index: number;
  formatDuration: (ms: number | undefined) => string;
}

function AudioFileRow({file, index, formatDuration}: AudioFileRowProps) {
  return (
    <div className="flex items-center gap-12 p-12 hover:bg-hover/50 transition-colors">
      {/* Track number */}
      <span className="w-24 text-center text-muted text-sm flex-shrink-0">
        {index + 1}
      </span>

      {/* Album art / icon */}
      <div className="w-40 h-40 rounded bg-alt flex items-center justify-center flex-shrink-0 overflow-hidden">
        {file.embedded_image ? (
          <img
            src={file.embedded_image}
            alt=""
            className="w-full h-full object-cover"
          />
        ) : (
          <MusicNoteIcon className="text-muted" size="sm" />
        )}
      </div>

      {/* Track info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-8">
          <p className="font-medium truncate">{file.title}</p>
          {file.error && (
            <Tooltip label={file.error}>
              <ErrorIcon className="text-danger flex-shrink-0" size="xs" />
            </Tooltip>
          )}
        </div>
        <p className="text-sm text-muted truncate">
          {file.artist || 'Unknown Artist'}
          {file.album && ` • ${file.album}`}
        </p>
      </div>

      {/* Duration */}
      <span className="text-sm text-muted flex-shrink-0 w-50 text-right">
        {formatDuration(file.duration)}
      </span>

      {/* View button */}
      <DialogTrigger type="modal">
        <Tooltip label={<Trans message="View metadata" />}>
          <IconButton size="sm" variant="outline">
            <VisibilityIcon />
          </IconButton>
        </Tooltip>
        <AudioMetadataModal audioFile={file} />
      </DialogTrigger>
    </div>
  );
}
