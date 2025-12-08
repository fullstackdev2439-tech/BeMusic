<?php

namespace App\Http\Controllers;

use App\Services\Providers\Spotify\SpotifyHttpClient;
use Common\Core\BaseController;
use Illuminate\Http\Request;

class FetchSpotifyTrackDataController extends BaseController
{
    public function __construct(
        protected SpotifyHttpClient $spotifyClient,
        protected Request $request,
    ) {
    }

    public function fetch(string $spotifyId)
    {
        $this->authorize('store', \App\Models\Track::class);

        // Validate Spotify ID format
        if (strlen($spotifyId) !== 22) {
            return $this->error('Invalid Spotify ID format', 422);
        }

        // Fetch track data from Spotifyimage.png
        $trackData = $this->spotifyClient->get("tracks/{$spotifyId}");

        if (empty($trackData) || !isset($trackData['id'])) {
            return $this->error('Track not found on Spotify', 404);
        }

        // Fetch audio features from Spotify
        $audioFeatures = $this->spotifyClient->get("audio-features/{$spotifyId}");

        // Prepare response with the data needed for the form
        $response = [
            'name' => $trackData['name'] ?? null,
            'duration' => $trackData['duration_ms'] ?? null,
            'album_name' => $trackData['album']['name'] ?? null,
            'album_id' => null, // Will be handled by frontend if album exists
            'image' => $trackData['album']['images'][0]['url'] ?? null,
            'spotify_id' => $trackData['id'] ?? null,
            'spotify_popularity' => $trackData['popularity'] ?? null,
            'src' => $trackData['external_urls']['spotify'] ?? null,
        ];

        // Add audio features if available
        if (!empty($audioFeatures) && isset($audioFeatures['id'])) {
            $response['danceability'] = $audioFeatures['danceability'] ?? null;
            $response['energy'] = $audioFeatures['energy'] ?? null;
            $response['speechiness'] = $audioFeatures['speechiness'] ?? null;
            $response['acousticness'] = $audioFeatures['acousticness'] ?? null;
            $response['instrumentalness'] = $audioFeatures['instrumentalness'] ?? null;
            $response['liveness'] = $audioFeatures['liveness'] ?? null;
            $response['valence'] = $audioFeatures['valence'] ?? null;
            $response['tempo'] = $audioFeatures['tempo'] ?? null;
            $response['loudness'] = $audioFeatures['loudness'] ?? null;
        }

        return $this->success(['track' => $response]);
    }
}

