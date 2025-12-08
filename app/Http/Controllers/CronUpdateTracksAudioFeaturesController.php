<?php

namespace App\Http\Controllers;

use App\Models\Track;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class CronUpdateTracksAudioFeaturesController extends Controller
{
    protected SpotifyHttpClient $spotifyClient;
    protected int $successCount = 0;
    protected int $errorCount = 0;
    protected int $skippedCount = 0;

    /**
     * Handle the cron request to update tracks audio features.
     * 
     * Usage in cPanel cron:
     * wget -q -O - "https://yourdomain.com/api/v1/cron/update-audio-features?token=YOUR_SECRET_TOKEN&limit=100"
     * or
     * curl -s "https://yourdomain.com/api/v1/cron/update-audio-features?token=YOUR_SECRET_TOKEN&limit=100"
     */
    public function __invoke(Request $request): JsonResponse
    {
        // Security: Check for cron token
        $cronToken = config('services.cron_token', env('CRON_TOKEN'));
        $providedToken = $request->query('token');

        if (!$cronToken || $providedToken !== $cronToken) {
            Log::warning('Unauthorized cron access attempt for audio features update');
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $this->spotifyClient = app(SpotifyHttpClient::class);

        $limit = (int) $request->query('limit', 500);
        $batchSize = (int) $request->query('batch', 50);

        Log::info('Starting cron audio features update...', [
            'limit' => $limit,
            'batch_size' => $batchSize
        ]);

        // Get tracks with spotify_id that need audio features update
        $query = Track::whereNotNull('spotify_id')
            ->where('spotify_id', '!=', '')
            ->limit($limit);

        $tracks = $query->get();
        $totalTracks = $tracks->count();

        if ($totalTracks === 0) {
            return response()->json([
                'success' => true,
                'message' => 'No tracks found with Spotify ID',
                'stats' => [
                    'total' => 0,
                    'success' => 0,
                    'skipped' => 0,
                    'errors' => 0
                ]
            ]);
        }

        // Process tracks in batches
        $tracks->chunk($batchSize)->each(function ($batchTracks) {
            $spotifyIds = $batchTracks->pluck('spotify_id')->filter()->toArray();

            if (empty($spotifyIds)) {
                return;
            }

            // Spotify API allows up to 100 IDs per request
            $chunks = array_chunk($spotifyIds, 100);

            foreach ($chunks as $chunk) {
                $this->processBatch($chunk, $batchTracks);

                // Rate limiting: sleep for 100ms between batches
                usleep(100000);
            }
        });

        $result = [
            'success' => true,
            'message' => 'Audio features update completed',
            'stats' => [
                'total' => $totalTracks,
                'success' => $this->successCount,
                'skipped' => $this->skippedCount,
                'errors' => $this->errorCount
            ]
        ];

        Log::info('Cron audio features update completed', $result['stats']);

        return response()->json($result);
    }

    /**
     * Process a batch of tracks to update their audio features.
     */
    protected function processBatch(array $spotifyIds, $tracks): void
    {
        try {
            // Fetch audio features for multiple tracks at once
            $idsString = implode(',', $spotifyIds);
            $audioFeaturesResponse = $this->spotifyClient->get("audio-features?ids={$idsString}");

            if (!isset($audioFeaturesResponse['audio_features'])) {
                $this->skippedCount += count($spotifyIds);
                return;
            }

            // Also fetch track details to get album_artist
            $tracksResponse = $this->spotifyClient->get("tracks?ids={$idsString}");
            $trackDetails = [];
            
            if (isset($tracksResponse['tracks'])) {
                foreach ($tracksResponse['tracks'] as $trackData) {
                    if ($trackData && isset($trackData['id'])) {
                        $trackDetails[$trackData['id']] = $trackData;
                    }
                }
            }

            // Update each track with its audio features
            foreach ($audioFeaturesResponse['audio_features'] as $audioFeatures) {
                if (!$audioFeatures || !isset($audioFeatures['id'])) {
                    $this->skippedCount++;
                    continue;
                }

                $spotifyId = $audioFeatures['id'];
                $track = $tracks->firstWhere('spotify_id', $spotifyId);

                if (!$track) {
                    $this->skippedCount++;
                    continue;
                }

                try {
                    $updateData = [
                        'danceability' => $audioFeatures['danceability'] ?? null,
                        'energy' => $audioFeatures['energy'] ?? null,
                        'speechiness' => $audioFeatures['speechiness'] ?? null,
                        'acousticness' => $audioFeatures['acousticness'] ?? null,
                        'instrumentalness' => $audioFeatures['instrumentalness'] ?? null,
                        'liveness' => $audioFeatures['liveness'] ?? null,
                        'valence' => $audioFeatures['valence'] ?? null,
                        'tempo' => $audioFeatures['tempo'] ?? null,
                        'loudness' => $audioFeatures['loudness'] ?? null,
                    ];

                    // Add album_artist if available from track details
                    if (isset($trackDetails[$spotifyId])) {
                        $trackData = $trackDetails[$spotifyId];
                        
                        // Get album artist(s) name
                        if (isset($trackData['album']['artists']) && !empty($trackData['album']['artists'])) {
                            $albumArtists = collect($trackData['album']['artists'])
                                ->pluck('name')
                                ->implode(', ');
                            $updateData['album_artist'] = $albumArtists;
                        }
                    }

                    $track->update($updateData);
                    $this->successCount++;
                } catch (\Exception $e) {
                    Log::error("Failed to update track {$track->id}: " . $e->getMessage());
                    $this->errorCount++;
                }
            }
        } catch (\Exception $e) {
            Log::error('Batch processing error: ' . $e->getMessage());
            $this->errorCount += count($spotifyIds);
        }
    }
}
