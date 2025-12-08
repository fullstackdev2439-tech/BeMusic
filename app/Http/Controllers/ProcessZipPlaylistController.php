<?php

namespace App\Http\Controllers;

use App\Models\Artist;
use App\Models\Playlist;
use App\Models\Track;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use App\Services\Tracks\CrupdateTrack;
use Common\Core\BaseController;
use Common\Files\Actions\CreateFileEntry;
use Common\Files\Actions\StoreFile;
use Common\Files\FileEntryPayload;
use getID3;
use getid3_lib;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use ZipArchive;

class ProcessZipPlaylistController extends BaseController
{
    protected SpotifyHttpClient $spotifyClient;
    protected CrupdateTrack $crupdateTrack;
    protected array $imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
    protected array $audioExtensions = ['mp3', 'wav', 'flac', 'ogg', 'aac', 'm4a', 'wma', 'aiff', 'opus'];

    public function __construct(
        SpotifyHttpClient $spotifyClient,
        CrupdateTrack $crupdateTrack
    ) {
        $this->spotifyClient = $spotifyClient;
        $this->crupdateTrack = $crupdateTrack;
    }

    public function process(Request $request)
    {
        $this->validate($request, [
            'zipFile' => 'required|file|mimes:zip|max:512000', // 500MB max
        ]);

        $zipFile = $request->file('zipFile');
        $extractPath = storage_path('app/temp/zip_' . Str::random(16));

        try {
            // Create temp directory
            File::ensureDirectoryExists($extractPath);

            // Extract ZIP file
            $zip = new ZipArchive();
            if ($zip->open($zipFile->getRealPath()) !== true) {
                return $this->error('Failed to open ZIP file', [], 400);
            }

            $zip->extractTo($extractPath);
            $zip->close();

            // Process extracted files
            $result = $this->processExtractedFiles($extractPath);

            // Clean up temp directory
            File::deleteDirectory($extractPath);

            return $this->success($result);

        } catch (\Exception $e) {
            // Clean up on error
            if (File::isDirectory($extractPath)) {
                File::deleteDirectory($extractPath);
            }

            Log::error('ZIP processing error: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString()
            ]);

            return $this->error('Failed to process ZIP file: ' . $e->getMessage(), [], 500);
        }
    }

    protected function processExtractedFiles(string $extractPath): array
    {
        $imageUrl = null;
        $audioFiles = [];

        // Get all files recursively
        $files = $this->getAllFiles($extractPath);

        foreach ($files as $filePath) {
            $extension = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
            $filename = pathinfo($filePath, PATHINFO_BASENAME);

            // Skip hidden files
            if (str_starts_with($filename, '.')) {
                continue;
            }

            // Process image files (only take the first one for playlist image)
            if (in_array($extension, $this->imageExtensions) && !$imageUrl) {
                $imageUrl = $this->storeImage($filePath, $extension);
            }

            // Process audio files
            if (in_array($extension, $this->audioExtensions)) {
                $metadata = $this->extractAudioMetadata($filePath, $filename, $extension);
                if ($metadata) {
                    $audioFiles[] = $metadata;
                }
            }
        }

        return [
            'playlistImage' => $imageUrl,
            'audioFiles' => $audioFiles,
            'totalFiles' => count($audioFiles),
        ];
    }

    protected function getAllFiles(string $directory): array
    {
        $files = [];
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($directory, \RecursiveDirectoryIterator::SKIP_DOTS)
        );

        foreach ($iterator as $file) {
            if ($file->isFile()) {
                $files[] = $file->getRealPath();
            }
        }

        return $files;
    }

    protected function storeImage(string $filePath, string $extension): ?string
    {
        try {
            $imageContent = File::get($filePath);
            $mimeType = match ($extension) {
                'jpg', 'jpeg' => 'image/jpeg',
                'png' => 'image/png',
                'gif' => 'image/gif',
                'bmp' => 'image/bmp',
                'webp' => 'image/webp',
                default => 'image/jpeg'
            };

            $filename = 'zip-playlist-' . Str::random(10) . '.' . $extension;
            $payload = new FileEntryPayload([
                'disk' => 'public',
                'diskPrefix' => 'playlist_media',
                'clientName' => $filename,
                'clientMime' => $mimeType,
                'clientSize' => strlen($imageContent),
            ]);

            app(StoreFile::class)->execute($payload, [
                'contents' => $imageContent,
            ]);

            $fileEntry = app(CreateFileEntry::class)->execute($payload);

            return $fileEntry->url;

        } catch (\Exception $e) {
            Log::error('Failed to store playlist image: ' . $e->getMessage());
            return null;
        }
    }

    protected function extractAudioMetadata(string $filePath, string $filename, string $extension): ?array
    {
        try {
            $getID3 = new getID3();
            $metadata = $getID3->analyze($filePath);
            getid3_lib::CopyTagsToComments($metadata);

            // Normalize metadata
            $comments = Arr::get($metadata, 'comments', []);
            $normalizedMetadata = array_map(function ($item) {
                return $item && is_array($item) ? Arr::first($item) : $item;
            }, Arr::except($comments, ['music_cd_identifier', 'text', 'picture']));

            // Note: Embedded image extraction disabled - using Spotify images instead
            // This saves processing time and storage space since we fetch images from Spotify API
            $embeddedImage = null;
            // if (isset($comments['picture']) && is_array($comments['picture'])) {
            //     $picture = Arr::first($comments['picture']);
            //     if ($picture && isset($picture['data'])) {
            //         $embeddedImage = $this->storeEmbeddedImage($picture);
            //     }
            // }

            // Store the audio file
            $audioUrl = $this->storeAudioFile($filePath, $filename, $extension);

            // Build result
            $result = [
                'id' => Str::uuid()->toString(),
                'filename' => $filename,
                'src' => $audioUrl, // Audio file URL
                'title' => $normalizedMetadata['title'] ?? pathinfo($filename, PATHINFO_FILENAME),
                'artist' => $normalizedMetadata['artist'] ?? null,
                'album' => $normalizedMetadata['album'] ?? null,
                'genre' => $normalizedMetadata['genre'] ?? null,
                'year' => $normalizedMetadata['year'] ?? $normalizedMetadata['date'] ?? null,
                'track_number' => $normalizedMetadata['track_number'] ?? $normalizedMetadata['track'] ?? null,
                'duration' => isset($metadata['playtime_seconds']) 
                    ? floor($metadata['playtime_seconds'] * 1000) 
                    : null,
                'duration_formatted' => $metadata['playtime_string'] ?? null,
                'bitrate' => isset($metadata['audio']['bitrate']) 
                    ? round($metadata['audio']['bitrate'] / 1000) . ' kbps' 
                    : null,
                'sample_rate' => isset($metadata['audio']['sample_rate']) 
                    ? $metadata['audio']['sample_rate'] . ' Hz' 
                    : null,
                'channels' => $metadata['audio']['channels'] ?? null,
                'channel_mode' => $metadata['audio']['channelmode'] ?? null,
                'format' => $metadata['fileformat'] ?? null,
                'codec' => $metadata['audio']['codec'] ?? $metadata['audio']['dataformat'] ?? null,
                'file_size' => $metadata['filesize'] ?? null,
                'file_size_formatted' => isset($metadata['filesize']) 
                    ? $this->formatFileSize($metadata['filesize']) 
                    : null,
                'encoder' => $normalizedMetadata['encoder'] ?? $normalizedMetadata['encoded_by'] ?? null,
                'comment' => $normalizedMetadata['comment'] ?? null,
                'album_artist' => $normalizedMetadata['band'] ?? $normalizedMetadata['album_artist'] ?? null,
                'lyrics' => $normalizedMetadata['unsynchronised_lyric'] ?? $normalizedMetadata['lyrics'] ?? null,
                'embedded_image' => $embeddedImage,
                // Store all raw metadata for the detail modal
                'raw_metadata' => [
                    'audio' => $metadata['audio'] ?? [],
                    'tags' => $normalizedMetadata,
                    'encoding' => $metadata['encoding'] ?? null,
                    'mime_type' => $metadata['mime_type'] ?? null,
                ],
            ];

            return $result;

        } catch (\Exception $e) {
            Log::error('Failed to extract metadata from ' . $filename . ': ' . $e->getMessage());
            return [
                'id' => Str::uuid()->toString(),
                'filename' => $filename,
                'title' => pathinfo($filename, PATHINFO_FILENAME),
                'error' => 'Failed to extract metadata',
            ];
        }
    }

    protected function storeAudioFile(string $filePath, string $filename, string $extension): ?string
    {
        try {
            $audioContent = File::get($filePath);
            $mimeType = match ($extension) {
                'mp3' => 'audio/mpeg',
                'wav' => 'audio/wav',
                'flac' => 'audio/flac',
                'ogg' => 'audio/ogg',
                'aac' => 'audio/aac',
                'm4a' => 'audio/mp4',
                'wma' => 'audio/x-ms-wma',
                'aiff' => 'audio/aiff',
                'opus' => 'audio/opus',
                default => 'audio/mpeg'
            };

            $storedFilename = Str::uuid() . '.' . $extension;
            $payload = new FileEntryPayload([
                'disk' => 'public',
                'diskPrefix' => 'track_media',
                'clientName' => $storedFilename,
                'clientMime' => $mimeType,
                'clientSize' => strlen($audioContent),
            ]);

            app(StoreFile::class)->execute($payload, [
                'contents' => $audioContent,
            ]);

            $fileEntry = app(CreateFileEntry::class)->execute($payload);

            return $fileEntry->url;

        } catch (\Exception $e) {
            Log::error('Failed to store audio file ' . $filename . ': ' . $e->getMessage());
            return null;
        }
    }

    protected function storeEmbeddedImage(array $picture): ?string
    {
        try {
            $mime = $picture['image_mime'] ?? 'image/jpeg';
            $extension = match ($mime) {
                'image/png' => 'png',
                'image/gif' => 'gif',
                'image/webp' => 'webp',
                default => 'jpg'
            };

            $filename = 'track-embedded-' . Str::random(10) . '.' . $extension;
            $payload = new FileEntryPayload([
                'disk' => 'public',
                'diskPrefix' => 'track_image_media',
                'clientName' => $filename,
                'clientMime' => $mime,
                'clientSize' => $picture['datalength'] ?? strlen($picture['data']),
            ]);

            app(StoreFile::class)->execute($payload, [
                'contents' => $picture['data'],
            ]);

            $fileEntry = app(CreateFileEntry::class)->execute($payload);

            return $fileEntry->url;

        } catch (\Exception $e) {
            Log::error('Failed to store embedded image: ' . $e->getMessage());
            return null;
        }
    }

    protected function formatFileSize(int $bytes): string
    {
        if ($bytes === 0) return '0 Bytes';
        $k = 1024;
        $sizes = ['Bytes', 'KB', 'MB', 'GB'];
        $i = floor(log($bytes) / log($k));
        return round($bytes / pow($k, $i), 2) . ' ' . $sizes[$i];
    }

    /**
     * Search for a track on Spotify by title and artist
     */
    protected function searchSpotifyTrack(string $title, ?string $artist): ?array
    {
        try {
            // Build search query - combine title and artist
            $query = $title;
            if ($artist) {
                // If multiple artists (separated by semicolon), use only the first one for Spotify search
                $firstArtist = $this->getFirstArtist($artist);
                $query .= ' ' . $firstArtist;
            }
            
            // URL encode the query
            $encodedQuery = urlencode($query);
            
            // Search on Spotify
            $response = $this->spotifyClient->get("search?q={$encodedQuery}&type=track&limit=1");
            
            // Check if we have results
            if (empty($response) || !isset($response['tracks']['items']) || empty($response['tracks']['items'])) {
                Log::info('No Spotify track found for: ' . $query);
                return null;
            }
            
            // Get the first result
            $track = $response['tracks']['items'][0];
            
            // Get album image (prefer largest available)
            $image = null;
            if (!empty($track['album']['images'])) {
                $image = $track['album']['images'][0]['url'] ?? null;
            }
            
            return [
                'spotify_id' => $track['id'] ?? null,
                'spotify_popularity' => $track['popularity'] ?? null,
                'image' => $image,
            ];
            
        } catch (\Exception $e) {
            Log::error('Failed to search Spotify for track: ' . $e->getMessage(), [
                'title' => $title,
                'artist' => $artist,
            ]);
            return null;
        }
    }

    /**
     * Extract the first artist name from a delimited list
     */
    protected function getFirstArtist(string $artist): string
    {
        // Split by common delimiters and get the first artist
        $artists = $this->parseArtists($artist);
        return $artists[0] ?? $artist;
    }

    /**
     * Parse multiple artists from a delimited string
     * Supports delimiters: semicolon (;), forward slash (/), comma (,)
     */
    protected function parseArtists(string $artistString): array
    {
        // Try different delimiters
        $delimiters = ['/', ';', ','];
        $artists = [$artistString];
        
        foreach ($delimiters as $delimiter) {
            if (strpos($artistString, $delimiter) !== false) {
                $artists = explode($delimiter, $artistString);
                break;
            }
        }
        
        // Trim whitespace from each artist and filter empty values
        $artists = array_filter(array_map('trim', $artists));
        
        Log::info('Parsed artists', [
            'original' => $artistString,
            'parsed' => $artists,
        ]);
        
        return array_values($artists);
    }

    /**
     * Search for an artist on Spotify by name
     */
    protected function searchSpotifyArtist(string $artistName): ?array
    {
        try {
            $encodedQuery = urlencode($artistName);
            
            // Search on Spotify for artist
            $response = $this->spotifyClient->get("search?q={$encodedQuery}&type=artist&limit=1");
            
            // Check if we have results
            if (empty($response) || !isset($response['artists']['items']) || empty($response['artists']['items'])) {
                Log::info('No Spotify artist found for: ' . $artistName);
                return null;
            }
            
            // Get the first result
            $artist = $response['artists']['items'][0];
            
            // Get the artist's image (prefer medium size)
            $image = null;
            if (!empty($artist['images'])) {
                $image = $artist['images'][0]['url'] ?? null;
            }
            
            return [
                'spotify_id' => $artist['id'] ?? null,
                'name' => $artist['name'] ?? $artistName,
                'image_small' => $image,
                'spotify_popularity' => $artist['popularity'] ?? null,
            ];
            
        } catch (\Exception $e) {
            Log::error('Failed to search Spotify for artist: ' . $e->getMessage(), [
                'artist_name' => $artistName,
            ]);
            return null;
        }
    }

    /**
     * Find or create an artist, enriching with Spotify data if creating new
     */
    protected function findOrCreateArtistWithSpotify(string $artistName): ?Artist
    {
        try {
            // First, check if artist already exists by name
            $artist = Artist::where('name', $artistName)->first();
            
            if ($artist) {
                Log::info('Found existing artist', [
                    'name' => $artistName,
                    'id' => $artist->id,
                ]);
                return $artist;
            }
            
            // Artist doesn't exist, search Spotify for their data
            Log::info('Creating new artist, searching Spotify', ['name' => $artistName]);
            $spotifyData = $this->searchSpotifyArtist($artistName);
            
            // Prepare artist data
            $artistData = ['name' => $artistName];
            
            if ($spotifyData) {
                Log::info('Found Spotify data for artist', [
                    'name' => $artistName,
                    'spotify_id' => $spotifyData['spotify_id'] ?? null,
                ]);
                
                // Add Spotify data if available
                if (!empty($spotifyData['spotify_id'])) {
                    $artistData['spotify_id'] = $spotifyData['spotify_id'];
                }
                if (!empty($spotifyData['image_small'])) {
                    $artistData['image_small'] = $spotifyData['image_small'];
                }
                if (isset($spotifyData['spotify_popularity'])) {
                    $artistData['spotify_popularity'] = $spotifyData['spotify_popularity'];
                }
            } else {
                Log::info('No Spotify data found, creating artist without Spotify info', [
                    'name' => $artistName,
                ]);
            }
            
            // Create the artist
            $artist = Artist::create($artistData);
            
            Log::info('Created new artist', [
                'name' => $artistName,
                'id' => $artist->id,
                'has_spotify_data' => !empty($spotifyData),
            ]);
            
            return $artist;
            
        } catch (\Exception $e) {
            Log::error('Failed to find or create artist: ' . $e->getMessage(), [
                'artist_name' => $artistName,
                'trace' => $e->getTraceAsString(),
            ]);
            return null;
        }
    }

    /**
     * Fetch audio features from Spotify for a given track ID
     */
    protected function fetchSpotifyAudioFeatures(string $spotifyId): ?array
    {
        try {
            // Fetch audio features from Spotify
            $audioFeatures = $this->spotifyClient->get("audio-features/{$spotifyId}");
            
            if (empty($audioFeatures) || !isset($audioFeatures['id'])) {
                Log::info('No audio features found for Spotify ID: ' . $spotifyId);
                return null;
            }
            
            return [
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
            
        } catch (\Exception $e) {
            Log::error('Failed to fetch Spotify audio features: ' . $e->getMessage(), [
                'spotify_id' => $spotifyId,
            ]);
            return null;
        }
    }

    /**
     * Create a playlist with tracks from processed ZIP data
     */
    public function createPlaylistWithTracks(Request $request)
    {
        $validated = $this->validate($request, [
            'name' => 'required|string|min:1|max:255',
            'description' => 'required|string|min:1',
            'public' => 'boolean',
            'collaborative' => 'boolean',
            'image' => 'nullable|string',
            'audioFiles' => 'required|array|min:1',
            'audioFiles.*.filename' => 'required|string',
            'audioFiles.*.title' => 'required|string',
            'audioFiles.*.artist' => 'nullable|string',
            'audioFiles.*.album' => 'nullable|string',
            'audioFiles.*.genre' => 'nullable|string',
            'audioFiles.*.year' => 'nullable|string',
            'audioFiles.*.track_number' => 'nullable|string',
            'audioFiles.*.duration' => 'nullable|integer',
            'audioFiles.*.bitrate' => 'nullable|string',
            'audioFiles.*.sample_rate' => 'nullable|string',
            'audioFiles.*.channels' => 'nullable|integer',
            'audioFiles.*.channel_mode' => 'nullable|string',
            'audioFiles.*.format' => 'nullable|string',
            'audioFiles.*.codec' => 'nullable|string',
            'audioFiles.*.file_size' => 'nullable|integer',
            'audioFiles.*.encoder' => 'nullable|string',
            'audioFiles.*.comment' => 'nullable|string',
            'audioFiles.*.album_artist' => 'nullable|string',
            'audioFiles.*.embedded_image' => 'nullable|string',
            'audioFiles.*.src' => 'nullable|string',
        ]);

        try {
            DB::beginTransaction();

            $userId = $userId = $request->user()->id;
            $createdTracks = [];

            // Create tracks
            foreach ($validated['audioFiles'] as $index => $audioData) {
                // Log each track data
                Log::info('Creating track', [
                    'index' => $index,
                    'title' => $audioData['title'] ?? 'N/A',
                    'album_artist' => $audioData['album_artist'] ?? 'NOT SET',
                    'has_album_artist_key' => array_key_exists('album_artist', $audioData),
                ]);
                
                // Search for Spotify data using title and artist
                $spotifyData = null;
                $audioFeatures = null;
                
                if (!empty($audioData['title'])) {
                    $originalArtist = $audioData['artist'] ?? null;
                    $firstArtist = $originalArtist ? $this->getFirstArtist($originalArtist) : null;
                    
                    Log::info('Searching Spotify for track', [
                        'title' => $audioData['title'],
                        'original_artist' => $originalArtist,
                        'first_artist_for_search' => $firstArtist,
                    ]);
                    
                    $spotifyData = $this->searchSpotifyTrack(
                        $audioData['title'],
                        $originalArtist
                    );
                    
                    Log::info('Spotify data', [
                        'spotifyData' => $spotifyData,
                    ]);
                    // If we found a Spotify track, fetch its audio features
                    if ($spotifyData && !empty($spotifyData['spotify_id'])) {
                        Log::info('Found Spotify track data', [
                            'spotify_id' => $spotifyData['spotify_id'],
                            'has_image' => !empty($spotifyData['image']),
                        ]);
                        $audioFeatures = $this->fetchSpotifyAudioFeatures($spotifyData['spotify_id']);
                    }
                }
                
                // Parse and process all artists from the artist string
                $artistIds = [];
                if (!empty($audioData['artist'])) {
                    $artistNames = $this->parseArtists($audioData['artist']);
                    
                    Log::info('Processing artists for track', [
                        'title' => $audioData['title'],
                        'artist_count' => count($artistNames),
                        'artists' => $artistNames,
                    ]);
                    
                    foreach ($artistNames as $artistName) {
                        $artist = $this->findOrCreateArtistWithSpotify($artistName);
                        if ($artist) {
                            $artistIds[] = $artist->id;
                        }
                    }
                }

                // Prepare track data with Spotify information
                $trackData = [
                    'name' => $audioData['title'],
                    'duration' => $audioData['duration'] ?? null,
                    'number' => $audioData['track_number'] ?? ($index + 1),
                    'image' => $spotifyData['image'] ?? null,
                    'src' => $audioData['src'] ?? null, // Audio file URL
                    // Metadata fields
                    'genre' => $audioData['genre'] ?? null,
                    'year' => $audioData['year'] ?? null,
                    'bitrate' => $audioData['bitrate'] ?? null,
                    'sample_rate' => $audioData['sample_rate'] ?? null,
                    'channels' => $audioData['channels'] ?? null,
                    'channel_mode' => $audioData['channel_mode'] ?? null,
                    'format' => $audioData['format'] ?? null,
                    'codec' => $audioData['codec'] ?? null,
                    'encoder' => $audioData['encoder'] ?? null,
                    'comment' => $audioData['comment'] ?? null,
                    'album_artist' => $audioData['artist'] ?? null,
                    'file_size' => $audioData['file_size'] ?? null,
                    'original_filename' => $audioData['filename'] ?? null,
                    // Add artists array for CrupdateTrack service
                    'artists' => $artistIds,
                ];
                
                // Add Spotify data if available
                if ($spotifyData) {
                    $trackData['spotify_id'] = $spotifyData['spotify_id'] ?? null;
                    $trackData['spotify_popularity'] = $spotifyData['spotify_popularity'] ?? null;
                }
                
                // Add audio features if available
                if ($audioFeatures) {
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

                // Create track using CrupdateTrack service (handles artist_track automatically)
                $track = $this->crupdateTrack->execute(
                    $trackData,
                    null,  // No initial track (creating new)
                    null,  // No album
                    false  // Don't load relations (for performance)
                );
                
                Log::info('Created track with artists', [
                    'track_id' => $track->id,
                    'artist_count' => count($artistIds),
                ]);

                $createdTracks[] = [
                    'track' => $track,
                    'position' => $index + 1,
                ];
            }

            Log::info('Creating playlist', ['name' => $validated['name'], 'description' => $validated['description'], 'public' => $validated['public'], 'collaborative' => $validated['collaborative'], 'image' => $validated['image'], 'owner_id' => $userId]);
            Playlist::unguard();
            // Create playlist
            $playlist = Playlist::create([
                'name' => $validated['name'],
                'description' => $validated['description'],
                'public' => $validated['public'] ?? true,
                'collaborative' => $validated['collaborative'] ?? false,
                'image' => $validated['image'] ?? null,
                'owner_id' => $userId,
            ]);

            // Attach tracks to playlist (playlist_track table)
            foreach ($createdTracks as $trackData) {
                DB::table('playlist_track')->insert([
                    'playlist_id' => $playlist->id,
                    'track_id' => $trackData['track']->id,
                    'position' => $trackData['position'],
                    'added_by' => $userId,
                ]);
            }

            // Add user as playlist owner (playlist_user table)
            DB::table('playlist_user')->insert([
                'playlist_id' => $playlist->id,
                'user_id' => $userId,
                'editor' => 1,
            ]);

            DB::commit();

            // Load relationships
            $playlist->load('editors');
            $playlist->loadCount('tracks');

            return $this->success([
                'playlist' => $playlist,
                'tracksCreated' => count($createdTracks),
            ]);

        } catch (\Exception $e) {
            DB::rollBack();
            
            Log::error('Failed to create playlist with tracks: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString()
            ]);

            return $this->error('Failed to create playlist: ' . $e->getMessage(), [], 500);
        }
    }
}

