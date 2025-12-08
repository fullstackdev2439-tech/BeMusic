import {Dialog} from '@ui/overlays/dialog/dialog';
import {DialogHeader} from '@ui/overlays/dialog/dialog-header';
import {Trans} from '@ui/i18n/trans';
import {DialogBody} from '@ui/overlays/dialog/dialog-body';
import {useForm} from 'react-hook-form';
import {Form} from '@ui/forms/form';
import {useDialogContext} from '@ui/overlays/dialog/dialog-context';
import {FormTextField} from '@ui/forms/input-field/text-field/text-field';
import {DialogFooter} from '@ui/overlays/dialog/dialog-footer';
import {Button} from '@ui/buttons/button';
import {FormSwitch} from '@ui/forms/toggle/switch';
import {
  ImportSoundCloudTrackPayload,
  useImportSoundCloudTrack,
} from '@app/admin/tracks-datatable-page/requests/use-import-soundcloud-track';

export function ImportSoundCloudTrackDialog() {
  const form = useForm<ImportSoundCloudTrackPayload>({
    defaultValues: {
      importLyrics: true,
    },
  });
  const {formId, close} = useDialogContext();
  const importTrack = useImportSoundCloudTrack();
  return (
    <Dialog>
      <DialogHeader>
        <Trans message="Import from SoundCloud" />
      </DialogHeader>
      <DialogBody>
        <Form
          id={formId}
          form={form}
          onSubmit={values => {
            importTrack.mutate(values, {
              onSuccess: response => {
                close(response);
              },
            });
          }}
        >
          <FormTextField
            autoFocus
            required
            name="soundcloudId"
            label={<Trans message="SoundCloud Track ID" />}
            className="mb-24"
            description={
              <Trans message="Enter the SoundCloud track ID. Only tracks marked as downloadable by the artist can have their audio imported." />
            }
          />
          <FormSwitch name="importLyrics" className="mb-24">
            <Trans message="Import lyrics" />
          </FormSwitch>
        </Form>
      </DialogBody>
      <DialogFooter>
        <Button onClick={() => close()}>
          <Trans message="Cancel" />
        </Button>
        <Button
          form={formId}
          variant="flat"
          color="primary"
          type="submit"
          disabled={importTrack.isPending}
        >
          <Trans message="Import" />
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

