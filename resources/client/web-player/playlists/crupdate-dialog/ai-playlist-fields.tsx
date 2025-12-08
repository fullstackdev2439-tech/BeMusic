import {FormTextField} from '@ui/forms/input-field/text-field/text-field';
import {Trans} from '@ui/i18n/trans';
import {FileUploadProvider} from '@common/uploads/uploader/file-upload-provider';
import {FormSwitch} from '@ui/forms/toggle/switch';
import {useTrans} from '@ui/i18n/use-trans';
import {message} from '@ui/i18n/message';
import {Fragment, useState} from 'react';
import {ImageIcon} from '@ui/icons/material/Image';
import {Button} from '@ui/buttons/button';
import {StarIcon} from '@ui/icons/material/Star';
import {FormSelect} from '@ui/forms/select/select';
import {Item} from '@ui/forms/listbox/item';
import {useFormContext} from 'react-hook-form';
import {useGeneratePlaylistImage} from '@app/web-player/playlists/requests/use-generate-playlist-image';
import {toast} from '@ui/toast/toast';
import {MusicNoteIcon} from '@ui/icons/material/MusicNote';

interface PlaylistTrack {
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

interface AIPlaylistFieldsProps {
  generatedTracks?: PlaylistTrack[];
  totalDuration?: number;
}

export function AIPlaylistFields({
  generatedTracks,
  totalDuration,
}: AIPlaylistFieldsProps) {
  const {trans} = useTrans();
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showCustomDuration, setShowCustomDuration] = useState(false);
  const form = useFormContext();
  const generateImage = useGeneratePlaylistImage();

  return (
    <Fragment>
      <div className="gap-28 md:flex">
        {/* AI Image Selector */}
        <FileUploadProvider>
          <div className="mb-24 md:mb-0">
            <div className="relative w-160 h-160 border-2 border-dashed border-divider rounded flex items-center justify-center bg-alt overflow-hidden">
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImageIcon className="text-muted" size="xl" />
              )}
            </div>
            <div className="mt-12 flex gap-8">
              <Button
                variant="outline"
                size="xs"
                className="flex-1"
                onClick={() => {
                  // Placeholder for upload functionality
                }}
              >
                <Trans message="Upload image" />
              </Button>
              <Button
                variant="flat"
                color="primary"
                size="xs"
                className="flex-1"
                startIcon={<StarIcon />}
                disabled={generateImage.isPending}
                onClick={() => {
                  const userPrompt = form.getValues('user_prompt');
                  
                  if (!userPrompt || userPrompt.trim() === '') {
                    toast.danger(
                      trans(
                        message('Please enter a user prompt first')
                      )
                    );
                    return;
                  }

                  generateImage.mutate(
                    {description: userPrompt.trim()},
                    {
                      onSuccess: response => {
                        setImagePreview(response.image.url);
                        form.setValue('image', response.image.url);
                        toast.positive(
                          trans(message('Image generated successfully!'))
                        );
                      },
                      onError: () => {
                        toast.danger(
                          trans(
                            message(
                              'Failed to generate image. Please try again.'
                            )
                          )
                        );
                      },
                    }
                  );
                }}
              >
                {generateImage.isPending ? (
                  <Trans message="Generating..." />
                ) : (
                  <Trans message="Generate by AI" />
                )}
              </Button>
            </div>
            {imagePreview && (
              <button
                type="button"
                className="text-xs text-muted mt-8 hover:underline"
                onClick={() => setImagePreview(null)}
              >
                <Trans message="Remove image" />
              </button>
            )}
          </div>
        </FileUploadProvider>

        <div className="mb-34 flex-auto">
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

      {/* AI-specific fields */}
      <FormTextField
        name="user_prompt"
        label={<Trans message="User prompt" />}
        inputElementType="textarea"
        rows={4}
        placeholder={trans(
          message(
            'Describe what kind of playlist you want AI to create. E.g., "Upbeat workout music" or "Relaxing jazz for studying"'
          )
        )}
        className="mb-24"
        required
      />

      <FormSelect
        name="duration"
        label={<Trans message="Playlist Duration" />}
        selectionMode="single"
        className="mb-24"
        onSelectionChange={(value: any) => {
          setShowCustomDuration(value === 'custom');
        }}
      >
        <Item value="0-30">
          <Trans message="0 - 30 minutes" />
        </Item>
        <Item value="31-60">
          <Trans message="31 - 60 minutes" />
        </Item>
        <Item value="61-90">
          <Trans message="61 - 90 minutes" />
        </Item>
        <Item value="91-120">
          <Trans message="91 - 120 minutes" />
        </Item>
        <Item value="121-150">
          <Trans message="121 - 150 minutes" />
        </Item>
        <Item value="151-180">
          <Trans message="151 - 180 minutes" />
        </Item>
        <Item value="181-210">
          <Trans message="181 - 210 minutes" />
        </Item>
        <Item value="211-240">
          <Trans message="211 - 240 minutes" />
        </Item>
        <Item value="custom">
          <Trans message="Custom minutes" />
        </Item>
      </FormSelect>

      {showCustomDuration && (
        <FormTextField
          name="customDuration"
          label={<Trans message="Custom Duration (minutes)" />}
          type="number"
          min={1}
          max={999}
          placeholder={trans(message('Enter custom duration in minutes'))}
          className="mb-24"
        />
      )}

      <FormTextField
        name="playlist_description"
        label={<Trans message="Playlist Description" />}
        inputElementType="textarea"
        rows={2}
        placeholder={trans(
          message('Generated description will appear here after making the list')
        )}
        className="mb-24"
      />

      {/* Generated Tracks List */}
      {generatedTracks && generatedTracks.length > 0 && (
        <div className="mt-24">
          <div className="flex items-center justify-between mb-16">
            <h3 className="text-lg font-semibold">
              <Trans message="Generated Playlist" />
            </h3>
            <div className="text-sm text-muted">
              {generatedTracks.length} <Trans message="tracks" /> •{' '}
              {totalDuration
                ? `${Math.round(totalDuration / 60000)} ${trans(message('minutes'))}`
                : ''}
            </div>
          </div>
          <div className="border border-divider rounded-lg overflow-hidden">
            <div className="max-h-400 overflow-y-auto">
              {generatedTracks.map((track, index) => (
                <div
                  key={track.track_id}
                  className="flex items-center gap-12 p-12 hover:bg-hover border-b border-divider last:border-b-0"
                >
                  <div className="text-sm text-muted w-24 text-right">
                    {index + 1}
                  </div>
                  <div className="w-48 h-48 flex-shrink-0 rounded overflow-hidden bg-alt">
                    {track.track_image ? (
                      <img
                        src={track.track_image}
                        alt={track.track_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <MusicNoteIcon className="text-muted" size="sm" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">
                      {track.track_name}
                    </div>
                    <div className="text-sm text-muted truncate">
                      {track.artists.map((artist, i) => (
                        <span key={artist.id}>
                          {i > 0 && ', '}
                          {artist.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-12">
                    {track.artists.length > 0 && (
                      <img
                        src={
                          track.artists[0].image ||
                          'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"%3E%3Cpath fill="%23999" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/%3E%3C/svg%3E'
                        }
                        alt={track.artists[0].name}
                        className="w-32 h-32 rounded-full object-cover bg-alt"
                      />
                    )}
                    {track.tempo && (
                      <div className="text-xs text-muted">
                        {Math.round(track.tempo)} BPM
                      </div>
                    )}
                    <div className="text-sm text-muted">
                      {track.duration
                        ? `${Math.floor(track.duration / 60000)}:${String(
                            Math.floor((track.duration % 60000) / 1000)
                          ).padStart(2, '0')}`
                        : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Fragment>
  );
}

