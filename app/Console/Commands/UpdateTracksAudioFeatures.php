<?php

namespace App\Console\Commands;

use App\Models\Track;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class UpdateTracksAudioFeatures extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'tracks:update-audio-features 
                            {--limit= : Limit the number of tracks to process}
                            {--batch=50 : Number of tracks to process in each batch}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Update audio features (danceability, energy, etc.) for all tracks with Spotify ID';

    protected SpotifyHttpClient $spotifyClient;
    protected int $successCount = 0;
    protected int $errorCount = 0;
    protected int $skippedCount = 0;

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->spotifyClient = app(SpotifyHttpClient::class);
        
        $this->info('Starting audio features update...');
        $this->newLine();

        // Get tracks with spotify_id
        $query = Track::whereNotNull('spotify_id')
            ->where('spotify_id', '!=', '');

        $limit = $this->option('limit');
        if ($limit) {
            $query->limit((int)$limit);
        }

        $totalTracks = $query->count();
        $this->info("Found {$totalTracks} tracks with Spotify ID");
        $this->newLine();

        if ($totalTracks === 0) {
            $this->warn('No tracks found with Spotify ID');
            return Command::SUCCESS;
        }

        $batchSize = (int)$this->option('batch');
        $bar = $this->output->createProgressBar($totalTracks);
        $bar->start();

        // Process tracks in chunks
        $query->chunk($batchSize, function ($tracks) use ($bar, $batchSize) {
            // Collect spotify IDs for batch request
            $spotifyIds = $tracks->pluck('spotify_id')->filter()->toArray();
            
            if (empty($spotifyIds)) {
                $bar->advance(count($tracks));
                return;
            }

            // Spotify API allows up to 100 IDs per request
            $chunks = array_chunk($spotifyIds, 100);
            
            foreach ($chunks as $chunk) {
                $this->processBatch($chunk, $tracks, $bar);
                
                // Rate limiting: sleep for 100ms between batches
                usleep(100000);
            }
        });

        $bar->finish();
        $this->newLine(2);

        // Display summary
        $this->info('Update completed!');
        $this->newLine();
        $this->table(
            ['Status', 'Count'],
            [
                ['Success', $this->successCount],
                ['Skipped (no data)', $this->skippedCount],
                ['Errors', $this->errorCount],
                ['Total', $totalTracks],
            ]
        );

        return Command::SUCCESS;
    }

    protected function processBatch(array $spotifyIds, $tracks, $bar)
    {
        try {
            // Fetch audio features for multiple tracks at once
            $idsString = implode(',', $spotifyIds);
            $response = $this->spotifyClient->get("audio-features?ids={$idsString}");

            if (!isset($response['audio_features'])) {
                $this->skippedCount += count($spotifyIds);
                $bar->advance(count($spotifyIds));
                return;
            }

            // Update each track with its audio features
            foreach ($response['audio_features'] as $audioFeatures) {
                if (!$audioFeatures || !isset($audioFeatures['id'])) {
                    $this->skippedCount++;
                    $bar->advance();
                    continue;
                }

                $spotifyId = $audioFeatures['id'];
                $track = $tracks->firstWhere('spotify_id', $spotifyId);

                if (!$track) {
                    $this->skippedCount++;
                    $bar->advance();
                    continue;
                }

                try {
                    $track->update([
                        'danceability' => $audioFeatures['danceability'] ?? null,
                        'energy' => $audioFeatures['energy'] ?? null,
                        'speechiness' => $audioFeatures['speechiness'] ?? null,
                        'acousticness' => $audioFeatures['acousticness'] ?? null,
                        'instrumentalness' => $audioFeatures['instrumentalness'] ?? null,
                        'liveness' => $audioFeatures['liveness'] ?? null,
                        'valence' => $audioFeatures['valence'] ?? null,
                        'tempo' => $audioFeatures['tempo'] ?? null,
                        'loudness' => $audioFeatures['loudness'] ?? null,
                    ]);

                    $this->successCount++;
                } catch (\Exception $e) {
                    Log::error("Failed to update track {$track->id}: " . $e->getMessage()); 
                    $this->errorCount++;
                }

                $bar->advance();
            }

        } catch (\Exception $e) {
            Log::error('Batch processing error: ' . $e->getMessage());
            $this->errorCount += count($spotifyIds);
            $bar->advance(count($spotifyIds));
        }
    }
}

