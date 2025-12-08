import React, { ReactNode } from 'react';
import { FormTextField } from '@ui/forms/input-field/text-field/text-field';
import { Trans } from '@ui/i18n/trans';
import { FormImageSelector } from '@common/uploads/components/image-selector';
import { FormArtistPicker } from '@app/web-player/artists/artist-picker/form-artist-picker';
import { FormNormalizedModelChipField } from '@common/tags/form-normalized-model-chip-field';
import { useTrans } from '@ui/i18n/use-trans';
import { message } from '@ui/i18n/message';
import { TAG_MODEL } from '@common/tags/tag';
import { GENRE_MODEL } from '@app/web-player/genres/genre';
import { useFormContext } from 'react-hook-form';
import { CreateTrackPayload } from '@app/admin/tracks-datatable-page/requests/use-create-track';
import { FormattedDuration } from '@ui/i18n/formatted-duration';
import { useSettings } from '@ui/settings/use-settings';
import { TrackFormUploadButton } from '@app/admin/tracks-datatable-page/track-form/track-form-upload-button';
import { useIsMobileMediaQuery } from '@ui/utils/hooks/is-mobile-media-query';
import { FormNormalizedModelField } from '@common/ui/normalized-model/normalized-model-field';
import { useSpotifyAutofill } from '@app/admin/tracks-datatable-page/track-form/use-spotify-autofill';

interface TrackFormProps {
  showExternalIdFields?: boolean;
  showAlbumField?: boolean;
  uploadButton?: ReactNode;
  hideSoundCloudAudioFeatures?: boolean;
}
export function TrackForm({
  showExternalIdFields,
  showAlbumField = true,
  uploadButton,
  hideSoundCloudAudioFeatures = false,
}: TrackFormProps) {
  const { trans } = useTrans();
  const isMobile = useIsMobileMediaQuery();

  // Auto-fill form from Spotify when spotify_id is entered
  if (showExternalIdFields && !hideSoundCloudAudioFeatures) {
    useSpotifyAutofill();
  }

  return (
    <div className="gap-24 md:flex">
      <div className="flex-shrink-0">
        <FormImageSelector
          name="image"
          diskPrefix="track_image"
          variant={isMobile ? 'input' : 'square'}
          label={isMobile ? <Trans message="Image" /> : null}
          previewSize={isMobile ? undefined : 'w-full md:w-224 aspect-square'}
          stretchPreview
        />
        <div className="mt-24">
          {uploadButton ? uploadButton : <TrackFormUploadButton />}
        </div>
      </div>
      <div className="mt-24 flex-auto md:mt-0">
        <FormTextField
          name="name"
          label={<Trans message="Name" />}
          className="mb-24"
          required
          autoFocus
        />
        {showAlbumField && (
          <FormNormalizedModelField
            className="mb-24"
            label={<Trans message="Album" />}
            name="album_id"
            endpoint="search/suggestions/album"
          />
        )}
        <FormArtistPicker name="artists" className="mb-24" />
        <FormNormalizedModelChipField
          label={<Trans message="Genres" />}
          placeholder={trans(message('+Add genre'))}
          model={GENRE_MODEL}
          name="genres"
          allowCustomValue
          className="mb-24"
        />
        <FormNormalizedModelChipField
          label={<Trans message="Tags" />}
          placeholder={trans(message('+Add tag'))}
          model={TAG_MODEL}
          name="tags"
          allowCustomValue
          className="mb-24"
        />
        <FormTextField
          name="description"
          label={<Trans message="Description" />}
          inputElementType="textarea"
          rows={5}
          className="mb-24"
        />
        <DurationField />
        {showExternalIdFields && <SourceField />}
        {showExternalIdFields && !hideSoundCloudAudioFeatures && <SpotifyIdField />}
        {showExternalIdFields && !hideSoundCloudAudioFeatures && <SpotifyAudioFeatures />}
      </div>
    </div>
  );
}

function SourceField() {
  return (
    <FormTextField
      name="src"
      label={<Trans message="Playback source" />}
      className="mb-24"
      minLength={1}
      maxLength={230}
      description={
        <Trans message="Supports audio, video, hls/dash stream and youtube video url. If left empty, best matching youtube video will be found automatically." />
      }
    />
  );
}

function SpotifyIdField() {
  const { spotify_is_setup } = useSettings();
  if (!spotify_is_setup) {
    return null;
  }
  return (
    <FormTextField
      name="spotify_id"
      label={<Trans message="Spotify ID" />}
      className="mb-24"
      minLength={22}
      maxLength={22}
    />
  );
}

function DurationField() {
  const { watch } = useFormContext<CreateTrackPayload>();
  return (
    <FormTextField
      required
      name="duration"
      label={<Trans message="Duration (in milliseconds)" />}
      className="mb-24"
      type="number"
      min={1}
      max={86400000}
      description={
        <Trans
          message="Will appear on the site as: :preview"
          values={{ preview: <FormattedDuration ms={watch('duration')} /> }}
        />
      }
    />
  );
}

function SpotifyAudioFeatures() {
  const { spotify_is_setup } = useSettings();
  if (!spotify_is_setup) {
    return null;
  }
  return (
    <>
      <div className="mb-12 mt-32">
        <h3 className="text-base font-semibold">
          <Trans message="Spotify Audio Features" />
        </h3>
      </div>
      <div className="grid grid-cols-1 gap-24 md:grid-cols-2">
        <FormTextField
          name="spotify_popularity"
          label={<Trans message="Spotify Popularity" />}
          type="number"
          step="1"
          min={0}
          max={100}
          className="mb-24"
          description={
            <Trans message="Popularity of the track on Spotify (0 to 100)" />
          }
        />
        <FormTextField
          name="danceability"
          label={<Trans message="Danceability" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="How suitable a track is for dancing (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="energy"
          label={<Trans message="Energy" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="Intensity and activity measure (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="speechiness"
          label={<Trans message="Speechiness" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="Presence of spoken words (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="acousticness"
          label={<Trans message="Acousticness" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="Confidence the track is acoustic (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="instrumentalness"
          label={<Trans message="Instrumentalness" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="Predicts if track contains no vocals (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="liveness"
          label={<Trans message="Liveness" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="Presence of audience in the recording (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="valence"
          label={<Trans message="Valence" />}
          type="number"
          step="0.00000001"
          min={0}
          max={1}
          description={
            <Trans message="Musical positiveness/cheerfulness (0.0 to 1.0)" />
          }
        />
        <FormTextField
          name="tempo"
          label={<Trans message="Tempo" />}
          type="number"
          step="0.001"
          min={0}
          max={1000}
          description={<Trans message="Estimated tempo in BPM" />}
        />
        <FormTextField
          name="loudness"
          label={<Trans message="Loudness" />}
          type="number"
          step="0.001"
          min={-60}
          max={10}
          description={
            <Trans message="Overall loudness in decibels (-60 to 10 dB)" />
          }
        />
      </div>
    </>
  );
}
