import {Dialog} from '@ui/overlays/dialog/dialog';
import {DialogHeader} from '@ui/overlays/dialog/dialog-header';
import {Trans} from '@ui/i18n/trans';
import {DialogBody} from '@ui/overlays/dialog/dialog-body';
import {CrupdatePlaylistFields} from '@app/web-player/playlists/crupdate-dialog/crupdate-playlist-fields';
import {AIPlaylistFields} from '@app/web-player/playlists/crupdate-dialog/ai-playlist-fields';
import {DialogFooter} from '@ui/overlays/dialog/dialog-footer';
import {Button} from '@ui/buttons/button';
import {useDialogContext} from '@ui/overlays/dialog/dialog-context';
import {
  CreatePlaylistPayload,
  useCreatePlaylist,
} from '@app/web-player/playlists/requests/use-create-playlist';
import {useForm} from 'react-hook-form';
import {Form} from '@ui/forms/form';
import {useState} from 'react';
import {Tabs} from '@ui/tabs/tabs';
import {TabList} from '@ui/tabs/tab-list';
import {Tab} from '@ui/tabs/tab';
import {TabPanel, TabPanels} from '@ui/tabs/tab-panels';

export function CreatePlaylistDialog() {
  const {close, formId} = useDialogContext();
  const form = useForm<CreatePlaylistPayload>();
  const createPlaylist = useCreatePlaylist(form);
  const [selectedTab, setSelectedTab] = useState(0);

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
          </TabList>
          <TabPanels>
            <TabPanel>
              <Form
                id={formId}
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
              <Form
                id={formId}
                form={form}
                onSubmit={values => {
                  createPlaylist.mutate(values, {
                    onSuccess: response => {
                      close(response.playlist);
                    },
                  });
                }}
              >
                <AIPlaylistFields />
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
          form={formId}
          type="submit"
          variant="flat"
          color="primary"
          disabled={createPlaylist.isPending}
        >
          <Trans message="Create" />
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
