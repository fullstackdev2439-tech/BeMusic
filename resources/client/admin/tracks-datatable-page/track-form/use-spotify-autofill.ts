import {useEffect, useRef} from 'react';
import {useFormContext} from 'react-hook-form';
import {useFetchSpotifyTrackData} from '@app/admin/tracks-datatable-page/requests/use-fetch-spotify-track-data';
import {CreateTrackPayload} from '@app/admin/tracks-datatable-page/requests/use-create-track';
import {toast} from '@ui/toast/toast';
import {message} from '@ui/i18n/message';

export function useSpotifyAutofill() {
  const {watch, setValue, getValues} = useFormContext<CreateTrackPayload>();
  const spotifyId = watch('spotify_id');
  const previousSpotifyIdRef = useRef<string | null>(null);

  // Fetch Spotify data when spotify_id changes
  const {data, isError, error} = useFetchSpotifyTrackData(spotifyId, {
    enabled: !!spotifyId && spotifyId !== previousSpotifyIdRef.current,
  });

  useEffect(() => {
    if (data?.track && spotifyId && spotifyId !== previousSpotifyIdRef.current) {
      const track = data.track;

      // Only set values if they're not already filled
      if (track.name && !getValues('name')) {
        setValue('name', track.name, {shouldDirty: true});
      }

      if (track.duration && !getValues('duration')) {
        setValue('duration', track.duration, {shouldDirty: true});
      }

      if (track.image && !getValues('image')) {
        setValue('image', track.image, {shouldDirty: true});
      }

      if (track.src && !getValues('src')) {
        setValue('src', track.src, {shouldDirty: true});
      }

      // Set spotify popularity
      if (track.spotify_popularity !== null && track.spotify_popularity !== undefined) {
        setValue('spotify_popularity', track.spotify_popularity, {
          shouldDirty: true,
        });
      }

      // Set audio features
      if (track.danceability !== null && track.danceability !== undefined) {
        setValue('danceability', track.danceability, {shouldDirty: true});
      }

      if (track.energy !== null && track.energy !== undefined) {
        setValue('energy', track.energy, {shouldDirty: true});
      }

      if (track.speechiness !== null && track.speechiness !== undefined) {
        setValue('speechiness', track.speechiness, {shouldDirty: true});
      }

      if (track.acousticness !== null && track.acousticness !== undefined) {
        setValue('acousticness', track.acousticness, {shouldDirty: true});
      }

      if (track.instrumentalness !== null && track.instrumentalness !== undefined) {
        setValue('instrumentalness', track.instrumentalness, {
          shouldDirty: true,
        });
      }

      if (track.liveness !== null && track.liveness !== undefined) {
        setValue('liveness', track.liveness, {shouldDirty: true});
      }

      if (track.valence !== null && track.valence !== undefined) {
        setValue('valence', track.valence, {shouldDirty: true});
      }

      if (track.tempo !== null && track.tempo !== undefined) {
        setValue('tempo', track.tempo, {shouldDirty: true});
      }

      if (track.loudness !== null && track.loudness !== undefined) {
        setValue('loudness', track.loudness, {shouldDirty: true});
      }

      // Update the previous Spotify ID reference
      previousSpotifyIdRef.current = spotifyId;

      toast(message('Track data imported from Spotify'));
    }
  }, [data, spotifyId, setValue, getValues]);

  useEffect(() => {
    if (isError && spotifyId) {
      toast.danger(message('Failed to fetch track data from Spotify'));
      console.error('Spotify fetch error:', error);
    }
  }, [isError, error, spotifyId]);
}

