import {Dialog} from '@ui/overlays/dialog/dialog';
import {DialogHeader} from '@ui/overlays/dialog/dialog-header';
import {Trans} from '@ui/i18n/trans';
import {DialogBody} from '@ui/overlays/dialog/dialog-body';
import {CrupdatePlaylistFields} from '@app/web-player/playlists/crupdate-dialog/crupdate-playlist-fields';
import {AIPlaylistFields} from '@app/web-player/playlists/crupdate-dialog/ai-playlist-fields';
import {ZipPlaylistFields} from '@app/web-player/playlists/crupdate-dialog/zip-playlist-fields';
import {DialogFooter} from '@ui/overlays/dialog/dialog-footer';
import {Button} from '@ui/buttons/button';
import {useDialogContext} from '@ui/overlays/dialog/dialog-context';
import {
  CreatePlaylistPayload,
  useCreatePlaylist,
} from '@app/web-player/playlists/requests/use-create-playlist';
import {
  CreatePlaylistFromZipPayload,
  useCreatePlaylistFromZip,
} from '@app/web-player/playlists/requests/use-create-playlist-from-zip';
import {
  GenerateAIPlaylistPayload,
  useGenerateAIPlaylist,
} from '@app/web-player/playlists/requests/use-generate-ai-playlist';
import {
  CreateAIPlaylistPayload,
  useCreateAIPlaylist,
} from '@app/web-player/playlists/requests/use-create-ai-playlist';
import {AudioFileMetadata} from '@app/web-player/playlists/requests/use-process-zip-playlist';
import {useForm} from 'react-hook-form';
import {Form} from '@ui/forms/form';
import {useState} from 'react';
import {Tabs} from '@ui/tabs/tabs';
import {TabList} from '@ui/tabs/tab-list';
import {Tab} from '@ui/tabs/tab';
import {TabPanel, TabPanels} from '@ui/tabs/tab-panels';
import {toast} from '@ui/toast/toast';
import {message} from '@ui/i18n/message';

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

export function CreatePlaylistDialog() {
  const {close, formId} = useDialogContext();
  const form = useForm<CreatePlaylistPayload>();
  const aiForm = useForm<GenerateAIPlaylistPayload>({
    defaultValues: {
      public: true,
      collaborative: false,
    },
  });
  const createAIPlaylistForm = useForm<CreateAIPlaylistPayload>();
  const zipForm = useForm<CreatePlaylistFromZipPayload>({
    defaultValues: {
      public: true,
      collaborative: false,
    },
  });
  const createPlaylist = useCreatePlaylist(form);
  const generateAIPlaylist = useGenerateAIPlaylist(aiForm);
  const createAIPlaylist = useCreateAIPlaylist(createAIPlaylistForm);
  const createPlaylistFromZip = useCreatePlaylistFromZip(zipForm);
  const [selectedTab, setSelectedTab] = useState(0);
  const [zipAudioFiles, setZipAudioFiles] = useState<AudioFileMetadata[]>([]);
  const [generatedTracks, setGeneratedTracks] = useState<PlaylistTrack[]>([]);
  const [totalDuration, setTotalDuration] = useState<number>(0);
  const [hasGeneratedTracks, setHasGeneratedTracks] = useState(false);

  const isAITab = selectedTab === 1;
  const isZipTab = selectedTab === 2;
  const isPending = isZipTab
    ? createPlaylistFromZip.isPending
    : isAITab
    ? hasGeneratedTracks
      ? createAIPlaylist.isPending
      : generateAIPlaylist.isPending
    : createPlaylist.isPending;

  // Use different form IDs for each tab
  const manualFormId = `${formId}-manual`;
  const aiFormId = `${formId}-ai`;
  const zipFormId = `${formId}-zip`;

  // Get the current form ID based on selected tab
  const currentFormId =
    selectedTab === 0 ? manualFormId : selectedTab === 1 ? aiFormId : zipFormId;

  const handleAISubmit = (values: GenerateAIPlaylistPayload) => {
    // If tracks are already generated, create the playlist
    if (hasGeneratedTracks) {
      // Validate name
      if (!values.name || values.name.trim() === '') {
        toast.danger(message('Please enter a playlist name'));
        return;
      }

      // Extract track IDs from generated tracks
      const trackIds = generatedTracks.map(track => track.track_id);

      // Create the playlist using the generated playlist_description
      createAIPlaylist.mutate(
        {
          name: values.name,
          description: values.playlist_description || 'AI-generated playlist',
          public: values.public ?? true,
          collaborative: values.collaborative ?? false,
          image: values.image,
          trackIds: trackIds,
        },
        {
          onSuccess: response => {
            toast.positive(message('Playlist created successfully!'));
            close(response.playlist);
          },
          onError: () => {
            toast.danger(message('Failed to create playlist'));
          },
        }
      );
      return;
    }

    // Otherwise, generate the track list
    // Validate user prompt
    if (!values.user_prompt || values.user_prompt.trim() === '') {
      toast.danger(message('Please enter a user prompt'));
      return;
    }

    // Generate AI playlist parameters
    generateAIPlaylist.mutate(values, {
      onSuccess: response => {
        toast.positive(message('AI playlist generated successfully!'));

        // Store the generated tracks
        if (response.playlist_tracks && response.playlist_tracks.length > 0) {
          setGeneratedTracks(response.playlist_tracks);
          setTotalDuration(response.total_duration || 0);
          setHasGeneratedTracks(true);

          // Populate the playlist_description field with the generated description
          if (response.playlist_description) {
            aiForm.setValue('playlist_description', response.playlist_description);
          }
        } else {
          toast.danger(message('No tracks found matching your criteria'));
        }

        // Don't close the dialog - keep it open to show results
      },
      onError: () => {
        toast.danger(message('Failed to generate AI playlist'));
      },
    });
  };

  const handleZipSubmit = (values: CreatePlaylistFromZipPayload) => {
    // Validate name
    if (!values.name || values.name.trim() === '') {
      toast.danger(message('Please enter a playlist name'));
      return;
    }

    // Validate description
    if (!values.description || values.description.trim() === '') {
      toast.danger(message('Please enter a playlist description'));
      return;
    }

    // Validate audio files
    if (zipAudioFiles.length === 0) {
      toast.danger(message('Please upload a ZIP file with audio tracks'));
      return;
    }

    // Create playlist with tracks
    createPlaylistFromZip.mutate(
      {
        ...values,
        audioFiles: zipAudioFiles,
      },
      {
        onSuccess: response => {
          close(response.playlist);
        },
      }
    );
  };

  return (
    <Dialog size="xl">
      <DialogHeader>
        <Trans message="New playlist" />
      </DialogHeader>
      <DialogBody>
        <Tabs selectedTab={selectedTab} onTabChange={setSelectedTab}>
          <TabList className="mb-24">
            <Tab>
              <Trans message="Manual" />
            </Tab>
            <Tab>
              <Trans message="AI Generated" />
            </Tab>
            <Tab>
              <Trans message="Zip Upload" />
            </Tab>
          </TabList>
          <TabPanels>
            <TabPanel>
              <Form
                id={manualFormId}
                form={form}
                onSubmit={values => {
                  createPlaylist.mutate(values, {
                    onSuccess: response => {
                      close(response.playlist);
                    },
                  });
                }}
              >
                <CrupdatePlaylistFields />
              </Form>
            </TabPanel>
            <TabPanel>
              <Form id={aiFormId} form={aiForm} onSubmit={handleAISubmit}>
                <AIPlaylistFields
                  generatedTracks={generatedTracks}
                  totalDuration={totalDuration}
                />
              </Form>
            </TabPanel>
            <TabPanel>
              <Form
                id={zipFormId}
                form={zipForm}
                onSubmit={handleZipSubmit}
              >
                <ZipPlaylistFields onAudioFilesChange={setZipAudioFiles} />
              </Form>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </DialogBody>
      <DialogFooter>
        <Button onClick={() => close()}>
          <Trans message="Cancel" />
        </Button>
        <Button
          form={currentFormId}
          type="submit"
          variant="flat"
          color="primary"
          disabled={isPending}
        >
          {isAITab ? (
            hasGeneratedTracks ? (
              <Trans message="Create a Playlist" />
            ) : (
              <Trans message="Make the List" />
            )
          ) : (
            <Trans message="Create" />
          )}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
