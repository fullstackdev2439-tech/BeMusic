<?php

namespace App\Http\Controllers;

use App\Models\Artist;
use App\Models\Track;
use App\Services\Lyrics\ImportLyrics;
use App\Services\Providers\SaveOrUpdate;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use App\Services\Providers\Spotify\SpotifyNormalizer;
use App\Services\Tracks\CrupdateTrack;
use Common\Core\BaseController;
use Common\Files\Actions\CreateFileEntry;
use Common\Files\Actions\StoreFile;
use Common\Files\FileEntryPayload;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class ImportSoundCloudController extends BaseController
{
    use SaveOrUpdate;

    protected string $clientId = 'Tbe9YspsDY5jcNlK6GmSimUxBQeXn8Ho';
    protected string $apiUrl = 'https://api-v2.soundcloud.com';

    public function __construct(
        protected Request $request,
        protected SpotifyHttpClient $spotifyClient,
        protected SpotifyNormalizer $spotifyNormalizer,
    ) {
    }

    /**
     * Import track from SoundCloud and save to database
     */
    public function importTrack()
    {
        $this->authorize('store', Track::class);

        $validated = $this->validate($this->request, [
            'soundcloudId' => 'required|string',
            'importLyrics' => 'nullable|boolean',
        ]);

        $soundcloudId = $validated['soundcloudId'];
        $importLyrics = $validated['importLyrics'] ?? false;

        try {
            // Fetch track from SoundCloud
            $url = "{$this->apiUrl}/tracks/{$soundcloudId}?client_id={$this->clientId}";
            $response = Http::timeout(15)->get($url);

            if (!$response->successful()) {
                Log::warning('SoundCloud track fetch failed', [
                    'soundcloud_id' => $soundcloudId,
                    'status' => $response->status(),
                ]);
                return $this->error('SoundCloud track not found', [], 404);
            }

            $scTrack = $response->json();

            if (empty($scTrack) || !isset($scTrack['id'])) {
                return $this->error('Invalid SoundCloud track data', [], 404);
            }

            Log::info('SoundCloud track fetched', [
                'id' => $scTrack['id'],
                'title' => $scTrack['title'] ?? 'N/A',
                'downloadable' => $scTrack['downloadable'] ?? false,
                'permalink_url' => $scTrack['permalink_url'] ?? 'N/A',
            ]);

            // Build stream URL from media transcodings if available
            $streamUrl = null;
            if (isset($scTrack['media']['transcodings']) && is_array($scTrack['media']['transcodings'])) {
                foreach ($scTrack['media']['transcodings'] as $transcoding) {
                    // Prefer progressive (direct) streams
                    if (isset($transcoding['format']['protocol']) && $transcoding['format']['protocol'] === 'progressive') {
                        $streamUrl = $transcoding['url'] . '?client_id=' . $this->clientId;
                        break;
                    }
                }
                // Fallback to first available stream
                if (!$streamUrl && !empty($scTrack['media']['transcodings'])) {
                    $streamUrl = $scTrack['media']['transcodings'][0]['url'] . '?client_id=' . $this->clientId;
                }
            }

            // Get artist info and save/find artist
            $artistIds = [];
            $artistName = null;
            if (isset($scTrack['user'])) {
                $artistName = $scTrack['user']['username'] ?? 'Unknown Artist';
                $artistImage = $this->getArtworkUrl($scTrack['user']['avatar_url'] ?? null);
                
                // Find existing artist in DB
                $existingArtist = Artist::where('name', $artistName)->first();
                
                if ($existingArtist) {
                    $artistIds[] = $existingArtist->id;
                } else {
                    // Artist not in DB - search Spotify and save if found
                    $savedArtist = $this->searchAndSaveArtistFromSpotify($artistName);
                    
                    if ($savedArtist) {
                        $artistIds[] = $savedArtist->id;
                        Log::info('Artist found on Spotify and saved', [
                            'name' => $savedArtist->name,
                            'spotify_id' => $savedArtist->spotify_id,
                        ]);
                    } else {
                        // Create new artist with SoundCloud data if Spotify not found
                        $newArtist = Artist::create([
                            'name' => $artistName,
                            'image_small' => $artistImage,
                        ]);
                        $artistIds[] = $newArtist->id;
                        Log::info('Artist created from SoundCloud data', [
                            'name' => $newArtist->name,
                        ]);
                    }
                }
            }

            // If track is downloadable, download and upload to storage
            $audioUrl = null;
            $downloadable = $scTrack['downloadable'] ?? false;
            $downloadUrl = isset($scTrack['download_url']) 
                ? $scTrack['download_url'] . '?client_id=' . $this->clientId 
                : null;
                
            if ($downloadable && !empty($downloadUrl)) {
                try {
                    $audioUrl = $this->downloadAndUploadAudio(
                        $downloadUrl,
                        $scTrack['title'] ?? 'track'
                    );
                } catch (\Exception $e) {
                    Log::warning('Failed to download SoundCloud audio', [
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            // Determine playback source priority:
            // 1. Downloaded file (if available)
            // 2. SoundCloud permalink URL (for embedded player)
            // 3. Stream URL (fallback, but may not work)
            $soundcloudPermalink = $scTrack['permalink_url'] ?? null;
            $playbackSource = $audioUrl ?: $soundcloudPermalink ?: $streamUrl;

            // Prepare track data for saving
            $trackSaveData = [
                'name' => $scTrack['title'] ?? 'Unknown Track',
                'duration' => $scTrack['duration'] ?? 0,
                'image' => $this->getArtworkUrl($scTrack['artwork_url'] ?? null),
                'description' => $scTrack['description'] ?? null,
                'src' => $playbackSource,
                'artists' => $artistIds,
            ];

            // Add genre if available
            if (!empty($scTrack['genre'])) {
                $trackSaveData['genres'] = [$scTrack['genre']];
            }

            // Save the track using CrupdateTrack service
            $track = app(CrupdateTrack::class)->execute($trackSaveData);

            Log::info('SoundCloud track saved successfully', [
                'track_id' => $track->id,
                'name' => $track->name,
                'src' => $playbackSource,
                'source_type' => $audioUrl ? 'downloaded' : ($soundcloudPermalink ? 'soundcloud_embed' : 'stream_url'),
            ]);

            // Import lyrics if requested (after track is saved)
            if ($importLyrics && !empty($artistName)) {
                try {
                    $lyricsResult = $this->fetchLyrics(
                        $artistName,
                        $track->name,
                        $track->duration
                    );
                    if ($lyricsResult) {
                        $track->lyric()->create(['text' => $lyricsResult['text']]);
                        Log::info('Lyrics saved for SoundCloud track', [
                            'track_id' => $track->id,
                        ]);
                    }
                } catch (\Exception $e) {
                    Log::warning('Failed to fetch lyrics for SoundCloud track', [
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            // Reload track with relations
            $track->load('artists', 'genres', 'tags');

            return $this->success(['track' => $track]);

        } catch (\Exception $e) {
            Log::error('SoundCloud import error: ' . $e->getMessage(), [
                'soundcloud_id' => $soundcloudId,
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->error('Failed to import from SoundCloud: ' . $e->getMessage(), [], 500);
        }
    }

    /**
     * Fetch lyrics using existing providers
     */
    protected function fetchLyrics(string $artistName, string $trackName, int $durationMs): ?array
    {
        $providers = [
            \App\Services\Lyrics\LrclibLyricsProvider::class,
            \App\Services\Lyrics\GoogleLyricsProvider::class,
        ];

        foreach ($providers as $providerClass) {
            try {
                $provider = app($providerClass);
                $result = $provider->getLyrics($artistName, $trackName, null, $durationMs);
                
                if (!empty($result)) {
                    $text = $result['syncedLyric'] ?? $result['plainLyric'] ?? null;
                    if ($text) {
                        return [
                            'text' => $text,
                            'is_synced' => isset($result['syncedLyric']),
                        ];
                    }
                }
            } catch (\Exception $e) {
                Log::warning("Lyrics provider {$providerClass} failed", [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return null;
    }

    /**
     * Download audio from SoundCloud and upload to storage
     */
    protected function downloadAndUploadAudio(string $downloadUrl, string $trackName): ?string
    {
        try {
            Log::info('Downloading SoundCloud audio', ['url' => $downloadUrl]);

            $response = Http::timeout(120)->get($downloadUrl);

            if (!$response->successful()) {
                Log::warning('SoundCloud audio download failed', [
                    'status' => $response->status(),
                ]);
                return null;
            }

            $audioContent = $response->body();
            $contentType = $response->header('Content-Type') ?? 'audio/mpeg';
            $extension = $this->getExtensionFromMime($contentType);

            $storedFilename = Str::uuid() . '.' . $extension;
            $payload = new FileEntryPayload([
                'disk' => 'public',
                'diskPrefix' => 'track_media',
                'clientName' => $storedFilename,
                'clientMime' => $contentType,
                'clientSize' => strlen($audioContent),
            ]);

            app(StoreFile::class)->execute($payload, [
                'contents' => $audioContent,
            ]);

            $fileEntry = app(CreateFileEntry::class)->execute($payload);

            Log::info('SoundCloud audio uploaded successfully', [
                'filename' => $storedFilename,
                'url' => $fileEntry->url,
            ]);

            return $fileEntry->url;

        } catch (\Exception $e) {
            Log::error('Failed to download/upload SoundCloud audio', [
                'error' => $e->getMessage(),
            ]);
            return null;
        }
    }

    protected function getExtensionFromMime(string $mime): string
    {
        return match ($mime) {
            'audio/mpeg', 'audio/mp3' => 'mp3',
            'audio/wav', 'audio/x-wav' => 'wav',
            'audio/ogg' => 'ogg',
            'audio/flac' => 'flac',
            'audio/aac' => 'aac',
            'audio/mp4', 'audio/m4a' => 'm4a',
            default => 'mp3',
        };
    }

    protected function getArtworkUrl(?string $url): ?string
    {
        if (!$url) {
            return null;
        }
        
        // Replace 'large' with 't500x500' for higher quality images
        return str_replace('large', 't500x500', $url);
    }

    /**
     * Search for artist on Spotify and save to DB if found
     */
    protected function searchAndSaveArtistFromSpotify(string $artistName): ?Artist
    {
        try {
            // Check if Spotify is configured
            $spotifyId = config('common.site.spotify.id');
            $spotifySecret = config('common.site.spotify.secret');
            if (empty($spotifyId) || empty($spotifySecret)) {
                Log::info('Spotify not configured, skipping artist search');
                return null;
            }

            // Search for artist on Spotify
            $query = urlencode($artistName);
            $response = $this->spotifyClient->get("search?q={$query}&type=artist&limit=5");
            
            if (empty($response['artists']['items'])) {
                Log::info('Artist not found on Spotify', ['name' => $artistName]);
                return null;
            }

            // Find best match (exact name match or first result)
            $spotifyArtist = null;
            foreach ($response['artists']['items'] as $item) {
                if (strtolower($item['name']) === strtolower($artistName)) {
                    $spotifyArtist = $item;
                    break;
                }
            }
            
            // Fallback to first result if no exact match
            if (!$spotifyArtist) {
                $spotifyArtist = $response['artists']['items'][0];
            }

            // Normalize the artist data
            $normalizedArtist = $this->spotifyNormalizer->artist($spotifyArtist);
            
            // Save or update artist in DB
            $this->saveOrUpdate([$normalizedArtist], 'artists');
            
            // Fetch and return the saved artist
            return Artist::where('spotify_id', $normalizedArtist['spotify_id'])->first();

        } catch (\Exception $e) {
            Log::warning('Failed to search/save artist from Spotify', [
                'artist' => $artistName,
                'error' => $e->getMessage(),
            ]);
            return null;
        }
    }
}

