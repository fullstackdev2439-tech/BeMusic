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

export function AIPlaylistFields() {
  const {trans} = useTrans();
  const [imagePreview, setImagePreview] = useState<string | null>(null);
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
                  const description = form.getValues('aiDescription');
                  
                  if (!description || description.trim() === '') {
                    toast.danger(
                      trans(
                        message('Please enter a playlist description first')
                      )
                    );
                    return;
                  }

                  generateImage.mutate(
                    {description: description.trim()},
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
        name="aiDescription"
        label={<Trans message="Playlist Description" />}
        inputElementType="textarea"
        rows={4}
        placeholder={trans(
          message(
            'Describe what kind of playlist you want AI to create. E.g., "Upbeat workout music" or "Relaxing jazz for studying"'
          )
        )}
        className="mb-24"
      />

      <FormSelect
        name="duration"
        label={<Trans message="Playlist Duration" />}
        selectionMode="single"
        className="mb-24"
      >
        <Item value="0-5">
          <Trans message="0 - 5 minutes" />
        </Item>
        <Item value="6-10">
          <Trans message="6 - 10 minutes" />
        </Item>
        <Item value="11-15">
          <Trans message="11 - 15 minutes" />
        </Item>
        <Item value="16-20">
          <Trans message="16 - 20 minutes" />
        </Item>
        <Item value="21-30">
          <Trans message="21 - 30 minutes" />
        </Item>
        <Item value="31-45">
          <Trans message="31 - 45 minutes" />
        </Item>
        <Item value="46-60">
          <Trans message="46 - 60 minutes" />
        </Item>
        <Item value="60+">
          <Trans message="60+ minutes" />
        </Item>
      </FormSelect>

      <FormTextField
        name="description"
        label={<Trans message="Additional Notes (Optional)" />}
        inputElementType="textarea"
        rows={2}
        placeholder={trans(
          message('Any additional preferences or notes for the playlist')
        )}
      />
    </Fragment>
  );
}

