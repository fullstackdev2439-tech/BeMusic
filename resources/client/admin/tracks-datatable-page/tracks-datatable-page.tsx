import React, {Fragment} from 'react';
import {DataTablePage} from '@common/datatable/page/data-table-page';
import {Trans} from '@ui/i18n/trans';
import {DeleteSelectedItemsAction} from '@common/datatable/page/delete-selected-items-action';
import {DataTableEmptyStateMessage} from '@common/datatable/page/data-table-emty-state-message';
import marketing from './music.svg';
import {DataTableAddItemButton} from '@common/datatable/data-table-add-item-button';
import {Link} from 'react-router';
import {TracksDatatableColumns} from '@app/admin/tracks-datatable-page/tracks-datatable-columns';
import {TracksDatatableFilters} from '@app/admin/tracks-datatable-page/tracks-datatable-filters';
import {useSettings} from '@ui/settings/use-settings';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {DialogTrigger} from '@ui/overlays/dialog/dialog-trigger';
import {Tooltip} from '@ui/tooltip/tooltip';
import {IconButton} from '@ui/buttons/icon-button';
import {ImportTrackDialog} from '@app/admin/tracks-datatable-page/import-track-dialog';
import {ImportSoundCloudTrackDialog} from '@app/admin/tracks-datatable-page/import-soundcloud-track-dialog';
import {PublishIcon} from '@ui/icons/material/Publish';
import {CloudDownloadIcon} from '@ui/icons/material/CloudDownload';

export function TracksDatatablePage() {
  return (
    <DataTablePage
      endpoint="tracks"
      title={<Trans message="Tracks" />}
      filters={TracksDatatableFilters}
      columns={TracksDatatableColumns}
      queryParams={{
        with: 'artists,lyric',
      }}
      actions={<Actions />}
      selectedActions={<DeleteSelectedItemsAction />}
      emptyStateMessage={
        <DataTableEmptyStateMessage
          image={marketing}
          title={<Trans message="No tracks have been created yet" />}
          filteringTitle={<Trans message="No matching tracks" />}
        />
      }
    />
  );
}

function Actions() {
  const {spotify_is_setup} = useSettings();
  const navigate = useNavigate();

  return (
    <Fragment>
      {spotify_is_setup && (
        <DialogTrigger
          type="modal"
          onClose={track => {
            if (track?.id) {
              navigate(`/admin/tracks/${track.id}/edit`);
            }
          }}
        >
          <Tooltip label={<Trans message="Import by spotify ID" />}>
            <IconButton
              variant="outline"
              color="primary"
              className="flex-shrink-0"
              size="sm"
            >
              <PublishIcon />
            </IconButton>
          </Tooltip>
          <ImportTrackDialog />
        </DialogTrigger>
      )}
      <DialogTrigger
        type="modal"
        onClose={response => {
          if (response?.track?.id) {
            navigate(`/admin/tracks/${response.track.id}/edit`);
          }
        }}
      >
        <Tooltip label={<Trans message="Import from SoundCloud" />}>
          <IconButton
            variant="outline"
            color="primary"
            className="flex-shrink-0"
            size="sm"
          >
            <CloudDownloadIcon />
          </IconButton>
        </Tooltip>
        <ImportSoundCloudTrackDialog />
      </DialogTrigger>
      <DataTableAddItemButton elementType={Link} to="new">
        <Trans message="Add new track" />
      </DataTableAddItemButton>
    </Fragment>
  );
}
