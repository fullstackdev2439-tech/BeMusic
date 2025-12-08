<?php

namespace App\Http\Controllers;

use App\Models\Album;
use App\Models\Artist;
use App\Models\Genre;
use App\Models\Playlist;
use App\Models\Track;
use App\Services\Albums\SyncAlbumWithSpotify;
use App\Services\Artists\SyncArtistWithSpotify;
use App\Services\Lyrics\ImportLyrics;
use App\Services\Providers\Spotify\SpotifyGenreArtists;
use App\Services\Providers\Spotify\SpotifyPlaylist;
use App\Services\Providers\Spotify\SpotifyTopTracks;
use App\Services\Providers\Spotify\SpotifyTrack;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use App\Services\Providers\Spotify\SpotifyNormalizer;
use App\Services\Tracks\CrupdateTrack;
use Common\Core\BaseController;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;

class ImportMediaController extends BaseController
{
    public function __construct(protected Request $request)
    {
    }

    public function import()
    {
        $modelType = request('modelType');
        $spotifyId = request('spotifyId');

        $namespace = modelTypeToNamespace(request('modelType'));
        $this->authorize('store', $namespace);

        $this->validate($this->request, [
            'modelType' => 'required|string',
        ]);

        switch ($modelType) {
            case Artist::MODEL_TYPE:
                $artist = (new SyncArtistWithSpotify())->execute(
                    Artist::firstOrCreate(['spotify_id' => $spotifyId]),
                    $this->request->all(),
                );
                return $this->success(['artist' => $artist]);
            case Album::MODEL_TYPE:
                $album = (new SyncAlbumWithSpotify())->execute(
                    Album::firstOrCreate(
                        ['spotify_id' => $spotifyId],
                        ['owner_id' => Auth::id()],
                    ),
                );
                Log::info('Album imported from Spotify', [
                    'spotify_id' => $spotifyId,
                    'album' => $album?->toArray(),
                    'user_id' => Auth::id(),
                ]);
                return $this->success(['album' => $album]);
            case Track::MODEL_TYPE:
                $track = Track::firstOrCreate(
                    ['spotify_id' => $spotifyId],
                    ['owner_id' => Auth::id()],
                );
                
                // Fetch track data from Spotify
                $spotifyHttpClient = app(SpotifyHttpClient::class);
                $spotifyTrackData = $spotifyHttpClient->get("tracks/{$spotifyId}");
                
                if (Arr::get($spotifyTrackData, 'id')) {
                    // Fetch audio features
                    $audioFeatures = $spotifyHttpClient->get("audio-features/{$spotifyId}");
                    
                    // Normalize track data
                    $normalizer = app(SpotifyNormalizer::class);
                    $normalizedTrack = $normalizer->track($spotifyTrackData);
                    
                    // Prepare track data for update
                    $trackData = [
                        'name' => $normalizedTrack['name'],
                        'duration' => $normalizedTrack['duration'],
                        'number' => $normalizedTrack['number'] ?? 0,
                        'spotify_popularity' => $normalizedTrack['spotify_popularity'] ?? null,
                        'image' => $normalizedTrack['album']['image'] ?? null,
                        'src' => $spotifyTrackData['external_urls']['spotify'] ?? null,
                    ];
                    
                    // Add audio features if available
                    if (!empty($audioFeatures) && isset($audioFeatures['id'])) {
                        $trackData['danceability'] = $audioFeatures['danceability'] ?? null;
                        $trackData['energy'] = $audioFeatures['energy'] ?? null;
                        $trackData['speechiness'] = $audioFeatures['speechiness'] ?? null;
                        $trackData['acousticness'] = $audioFeatures['acousticness'] ?? null;
                        $trackData['instrumentalness'] = $audioFeatures['instrumentalness'] ?? null;
                        $trackData['liveness'] = $audioFeatures['liveness'] ?? null;
                        $trackData['valence'] = $audioFeatures['valence'] ?? null;
                        $trackData['tempo'] = $audioFeatures['tempo'] ?? null;
                        $trackData['loudness'] = $audioFeatures['loudness'] ?? null;
                    }
                    
                    // Handle album
                    $albumData = null;
                    if (isset($normalizedTrack['album'])) {
                        $album = Album::firstOrCreate(
                            ['spotify_id' => $normalizedTrack['album']['spotify_id']],
                            [
                                'name' => $normalizedTrack['album']['name'],
                                'image' => $normalizedTrack['album']['image'],
                                'release_date' => $normalizedTrack['album']['release_date'] ?? null,
                                'owner_id' => Auth::id(),
                            ]
                        );
                        $albumData = ['id' => $album->id];
                        
                        // Handle album artists
                        if (isset($normalizedTrack['album']['artists'])) {
                            $albumArtistIds = [];
                            foreach ($normalizedTrack['album']['artists'] as $artistData) {
                                $artist = Artist::firstOrCreate(
                                    ['spotify_id' => $artistData['spotify_id']],
                                    ['name' => $artistData['name']]
                                );
                                $albumArtistIds[] = $artist->id;
                            }
                            $album->artists()->sync($albumArtistIds);
                        }
                    }
                    
                    // Handle track artists
                    $trackArtistIds = [];
                    if (isset($normalizedTrack['artists'])) {
                        foreach ($normalizedTrack['artists'] as $artistData) {
                            $artist = Artist::firstOrCreate(
                                ['spotify_id' => $artistData['spotify_id']],
                                ['name' => $artistData['name']]
                            );
                            $trackArtistIds[] = $artist->id;
                        }
                        $trackData['artists'] = $trackArtistIds;
                    }
                    
                    // Update track using CrupdateTrack service
                    $track = app(CrupdateTrack::class)->execute(
                        $trackData,
                        $track,
                        $albumData,
                        true
                    );
                    
                    // Import lyrics if requested
                    if ($this->request->get('importLyrics')) {
                        app(ImportLyrics::class)->execute($track->id);
                    }
                }
                return $this->success(['track' => $track]);
            case Playlist::MODEL_TYPE:
                $data = app(SpotifyPlaylist::class)->getContent($spotifyId);
                if (!$data) {
                    return $this->error('Could not import playlist');
                }
                Playlist::unguard();
                $playlist = Playlist::firstOrCreate(
                    ['spotify_id' => $spotifyId],
                    ['owner_id' => Auth::id()],
                );
                $playlist->editors()->syncWithoutDetaching([Auth::id()]);
                $playlist->fill($data['playlist'])->save();
                $playlist->tracks()->sync($data['tracks']);
                return $this->success(['playlist' => $playlist]);
            case Genre::MODEL_TYPE:
                $genre = Genre::find($this->request->get('genreId'));
                $artists = app(SpotifyGenreArtists::class)->getContent($genre);
                return $this->success([
                    'genre' => $genre,
                    'artists' => $artists,
                ]);
        }

        return $this->error('Invalid model type');
    }
}
