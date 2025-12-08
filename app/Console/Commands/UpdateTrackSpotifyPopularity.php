<?php

namespace App\Console\Commands;

use App\Models\Track;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use Illuminate\Console\Command;

class UpdateTrackSpotifyPopularity extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'tracks:update-spotify-popularity {--limit=100 : Number of tracks to process per run}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Update spotify_popularity for tracks that have spotify_id and energy but missing popularity';

    protected SpotifyHttpClient $spotifyClient;

    public function __construct(SpotifyHttpClient $spotifyClient)
    {
        parent::__construct();
        $this->spotifyClient = $spotifyClient;
    }

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->info('Starting to update track spotify_popularity using batch processing...');
        
        $limit = (int) $this->option('limit');
        
        // Get tracks that have spotify_id and energy but missing spotify_popularity
        $tracks = Track::whereNotNull('spotify_id')
            ->where('spotify_id', '!=', '')
            ->whereNotNull('energy')
            ->whereNull('spotify_popularity')
            ->limit($limit)
            ->get();
        
        if ($tracks->isEmpty()) {
            $this->warn('No tracks found that need spotify_popularity update.');
            return 0;
        }
        
        $this->info("Found {$tracks->count()} tracks to update.");
        
        // Process in chunks of 50 (Spotify API limit)
        $chunks = $tracks->chunk(50);
        $totalChunks = $chunks->count();
        
        $this->info("Processing in {$totalChunks} batches of up to 50 tracks each...");
        
        $progressBar = $this->output->createProgressBar($totalChunks);
        $progressBar->start();
        
        $updated = 0;
        $skipped = 0;
        $failed = 0;
        
        foreach ($chunks as $chunkIndex => $chunk) {
            try {
                // Get Spotify IDs for this chunk
                $spotifyIds = $chunk->pluck('spotify_id')->toArray();
                
                // Fetch data for all tracks in this chunk (single API call)
                $spotifyTracksData = $this->fetchMultipleSpotifyTracks($spotifyIds);
                
                // Update tracks with received data
                foreach ($chunk as $track) {
                    if (isset($spotifyTracksData[$track->spotify_id])) {
                        $popularity = $spotifyTracksData[$track->spotify_id]['popularity'] ?? null;
                        
                        if ($popularity !== null) {
                            $track->update(['spotify_popularity' => $popularity]);
                            $updated++;
                        } else {
                            $skipped++;
                        }
                    } else {
                        $skipped++;
                    }
                }
                
            } catch (\Exception $e) {
                $this->error("\nFailed to process batch " . ($chunkIndex + 1) . ": " . $e->getMessage());
                $failed += $chunk->count();
            }
            
            $progressBar->advance();
            
            // Small delay between batches to avoid rate limiting
            if ($chunkIndex < $totalChunks - 1) {
                usleep(200000); // 0.2 second delay between batches
            }
        }
        
        $progressBar->finish();
        $this->newLine(2);
        
        $this->info("Update complete!");
        $this->table(
            ['Status', 'Count'],
            [
                ['Updated', $updated],
                ['Skipped', $skipped],
                ['Failed', $failed],
                ['Total', $tracks->count()],
            ]
        );
        
        return 0;
    }
    
    /**
     * Fetch multiple tracks data from Spotify in a single API call
     * Spotify allows up to 50 track IDs per request
     */
    protected function fetchMultipleSpotifyTracks(array $spotifyIds): array
    {
        try {
            if (empty($spotifyIds)) {
                return [];
            }
            
            // Spotify API accepts up to 50 IDs
            $spotifyIds = array_slice($spotifyIds, 0, 50);
            $idsString = implode(',', $spotifyIds);
            
            $response = $this->spotifyClient->get("tracks?ids={$idsString}");
            
            if (empty($response) || !isset($response['tracks'])) {
                return [];
            }
            
            // Map tracks by spotify_id for easy lookup
            $tracksMap = [];
            foreach ($response['tracks'] as $track) {
                if ($track && isset($track['id'])) {
                    $tracksMap[$track['id']] = [
                        'popularity' => $track['popularity'] ?? null,
                    ];
                }
            }
            
            return $tracksMap;
            
        } catch (\Exception $e) {
            $this->warn("Error fetching batch Spotify data: " . $e->getMessage());
            return [];
        }
    }
}
