<?php

namespace App\Console\Commands;

use App\Models\Artist;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use Illuminate\Console\Command;

class UpdateArtistsFromSpotify extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'artists:update-from-spotify {--limit=100 : Number of artists to process per run}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Update artist data (spotify_followers, spotify_popularity, image_small) from Spotify using their spotify_id';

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
        $this->info('Starting to update artists from Spotify...');
        
        $limit = (int) $this->option('limit');
        
        // Get artists that have spotify_id but missing data
        $artists = Artist::whereNotNull('spotify_id')
            ->where('spotify_id', '!=', '')
            ->limit($limit)
            ->get();
        
        if ($artists->isEmpty()) {
            $this->warn('No artists found with spotify_id to update.');
            return 0;
        }
        
        $this->info("Found {$artists->count()} artists to update.");
        
        $progressBar = $this->output->createProgressBar($artists->count());
        $progressBar->start();
        
        $updated = 0;
        $skipped = 0;
        $failed = 0;
        
        foreach ($artists as $artist) {
            try {
                $spotifyData = $this->fetchSpotifyArtist($artist->spotify_id);
                
                if ($spotifyData) {
                    $artist->update([
                        'spotify_followers' => $spotifyData['spotify_followers'] ?? null,
                        'spotify_popularity' => $spotifyData['spotify_popularity'] ?? null,
                        'image_small' => $spotifyData['image_small'] ?? $artist->image_small,
                    ]);
                    $updated++;
                } else {
                    $skipped++;
                }
            } catch (\Exception $e) {
                $this->error("\nFailed to update artist {$artist->name}: " . $e->getMessage());
                $failed++;
            }
            
            $progressBar->advance();
            
            // Add a small delay to avoid rate limiting
            usleep(100000); // 0.1 second delay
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
                ['Total', $artists->count()],
            ]
        );
        
        return 0;
    }
    
    /**
     * Fetch artist data from Spotify
     */
    protected function fetchSpotifyArtist(string $spotifyId): ?array
    {
        try {
            $response = $this->spotifyClient->get("artists/{$spotifyId}");
            
            if (empty($response) || !isset($response['id'])) {
                return null;
            }
            
            // Get the artist's image (prefer medium size, fallback to first available)
            $image = null;
            if (!empty($response['images'])) {
                // Try to find medium size image
                foreach ($response['images'] as $img) {
                    if (isset($img['height']) && $img['height'] >= 300 && $img['height'] <= 400) {
                        $image = $img['url'];
                        break;
                    }
                }
                // Fallback to first image
                if (!$image && isset($response['images'][0])) {
                    $image = $response['images'][0]['url'];
                }
            }
            
            return [
                'spotify_followers' => $response['followers']['total'] ?? null,
                'spotify_popularity' => $response['popularity'] ?? null,
                'image_small' => $image,
            ];
        } catch (\Exception $e) {
            $this->warn("Error fetching Spotify data for artist ID {$spotifyId}: " . $e->getMessage());
            return null;
        }
    }
}
