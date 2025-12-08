<?php

namespace App\Console\Commands;

use App\Models\Track;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class UpdateTracksFromSpotify extends Command
{
    protected $signature = 'tracks:update-from-spotify 
                            {--limit=0 : Limit number of tracks to update (0 = all)}
                            {--chunk=50 : Number of tracks per API batch (max 50)}
                            {--skip-features : Skip updating audio features}
                            {--only-missing : Only update tracks with missing data}';

    protected $description = 'Update tracks with Spotify data (duration, popularity, audio features) using batch API calls';

    protected SpotifyHttpClient $spotify;
    protected int $updatedCount = 0;
    protected int $errorCount = 0;
    protected int $skippedCount = 0;

    public function __construct()
    {
        parent::__construct();
    }

    public function handle(): int
    {
        $this->spotify = app(SpotifyHttpClient::class);

        // Check if Spotify is configured
        $spotifyId = config('common.site.spotify.id');
        $spotifySecret = config('common.site.spotify.secret');
        
        if (empty($spotifyId) || empty($spotifySecret)) {
            $this->error('Spotify API credentials not configured. Please set SPOTIFY_ID and SPOTIFY_SECRET in .env');
            return 1;
        }

        $limit = (int) $this->option('limit');
        $chunkSize = min((int) $this->option('chunk'), 50); // Spotify max is 50
        $skipFeatures = $this->option('skip-features');
        $onlyMissing = $this->option('only-missing');

        $this->info('Starting Spotify data update...');
        $this->info("Chunk size: {$chunkSize}");

        // Build query for tracks with spotify_id
        $query = Track::whereNotNull('spotify_id')
            ->where('spotify_id', '!=', '');

        if ($onlyMissing) {
            $query->where(function ($q) {
                $q->whereNull('duration')
                    ->orWhereNull('spotify_popularity')
                    ->orWhereNull('tempo');
            });
            $this->info('Only updating tracks with missing data');
        }

        if ($limit > 0) {
            $query->limit($limit);
            $this->info("Limiting to {$limit} tracks");
        }

        $totalTracks = $query->count();
        $this->info("Found {$totalTracks} tracks to process");

        if ($totalTracks === 0) {
            $this->info('No tracks to update.');
            return 0;
        }

        $progressBar = $this->output->createProgressBar($totalTracks);
        $progressBar->start();

        // Process in chunks
        $query->select(['id', 'spotify_id', 'name'])
            ->chunk($chunkSize, function ($tracks) use ($progressBar, $skipFeatures, $chunkSize) {
                $spotifyIds = $tracks->pluck('spotify_id')->toArray();
                $trackMap = $tracks->keyBy('spotify_id');

                // Batch fetch track data
                $trackData = $this->fetchTracksBatch($spotifyIds);
                
                // Batch fetch audio features (if not skipped)
                $audioFeatures = [];
                if (!$skipFeatures) {
                    $audioFeatures = $this->fetchAudioFeaturesBatch($spotifyIds);
                }

                // Update each track
                foreach ($tracks as $track) {
                    try {
                        $spotifyTrack = $trackData[$track->spotify_id] ?? null;
                        $features = $audioFeatures[$track->spotify_id] ?? null;

                        if (!$spotifyTrack) {
                            $this->skippedCount++;
                            $progressBar->advance();
                            continue;
                        }

                        $updateData = [
                            'duration' => $spotifyTrack['duration_ms'] ?? $track->duration,
                            'spotify_popularity' => $spotifyTrack['popularity'] ?? $track->spotify_popularity,
                        ];

                        if ($features) {
                            $updateData = array_merge($updateData, [
                                'danceability' => $features['danceability'] ?? null,
                                'energy' => $features['energy'] ?? null,
                                'speechiness' => $features['speechiness'] ?? null,
                                'acousticness' => $features['acousticness'] ?? null,
                                'instrumentalness' => $features['instrumentalness'] ?? null,
                                'liveness' => $features['liveness'] ?? null,
                                'valence' => $features['valence'] ?? null,
                                'tempo' => $features['tempo'] ?? null,
                                'loudness' => $features['loudness'] ?? null,
                            ]);
                        }

                        $track->update($updateData);
                        $this->updatedCount++;

                    } catch (\Exception $e) {
                        $this->errorCount++;
                        Log::warning("Failed to update track {$track->id}: " . $e->getMessage());
                    }

                    $progressBar->advance();
                }

                // Small delay to avoid rate limiting
                usleep(100000); // 100ms delay between chunks
            });

        $progressBar->finish();
        $this->newLine(2);

        $this->info("Update complete!");
        $this->info("Updated: {$this->updatedCount}");
        $this->info("Skipped: {$this->skippedCount}");
        $this->info("Errors: {$this->errorCount}");

        return 0;
    }

    /**
     * Fetch multiple tracks in a single API call
     */
    protected function fetchTracksBatch(array $spotifyIds): array
    {
        if (empty($spotifyIds)) {
            return [];
        }

        try {
            $idsString = implode(',', $spotifyIds);
            $response = $this->spotify->get("tracks?ids={$idsString}");

            if (empty($response['tracks'])) {
                return [];
            }

            $result = [];
            foreach ($response['tracks'] as $track) {
                if ($track && isset($track['id'])) {
                    $result[$track['id']] = $track;
                }
            }

            return $result;

        } catch (\Exception $e) {
            Log::error('Failed to fetch tracks batch: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Fetch audio features for multiple tracks in a single API call
     */
    protected function fetchAudioFeaturesBatch(array $spotifyIds): array
    {
        if (empty($spotifyIds)) {
            return [];
        }

        try {
            $idsString = implode(',', $spotifyIds);
            $response = $this->spotify->get("audio-features?ids={$idsString}");

            if (empty($response['audio_features'])) {
                return [];
            }

            $result = [];
            foreach ($response['audio_features'] as $feature) {
                if ($feature && isset($feature['id'])) {
                    $result[$feature['id']] = $feature;
                }
            }

            return $result;

        } catch (\Exception $e) {
            Log::error('Failed to fetch audio features batch: ' . $e->getMessage());
            return [];
        }
    }
}

