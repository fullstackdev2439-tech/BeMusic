<?php

namespace App\Http\Controllers;

use App\Services\Providers\Spotify\SpotifyHttpClient;
use Common\Core\BaseController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class SpotifySearchController extends BaseController
{
    public function __construct(
        protected SpotifyHttpClient $spotifyClient
    ) {
    }

    /**
     * Search Spotify for artists, tracks, albums, or playlists
     */
    public function search(Request $request)
    {
        $validated = $this->validate($request, [
            'query' => 'required|string|min:1|max:255',
            'type' => 'nullable|string|in:artist,track,album,playlist',
            'limit' => 'nullable|integer|min:1|max:50',
            'offset' => 'nullable|integer|min:0',
        ]);

        try {
            $query = urlencode($validated['query']);
            $type = $validated['type'] ?? 'artist';
            $limit = (int) ($validated['limit'] ?? 20);
            $offset = (int) ($validated['offset'] ?? 0);

            Log::info('Searching Spotify', [
                'query' => $validated['query'],
                'type' => $type,
                'limit' => $limit,
                'offset' => $offset,
            ]);

            // Search on Spotify
            $response = $this->spotifyClient->get("search?q={$query}&type={$type}&limit={$limit}&offset={$offset}");

            if (empty($response)) {
                Log::warning('Empty Spotify response', [
                    'query' => $validated['query'],
                    'type' => $type,
                    'offset' => $offset,
                ]);
                return $this->success($this->emptyResponse($type));
            }

            // Format results based on type
            $result = $this->formatResponse($response, $type);
            
            // Add pagination info
            $result['offset'] = $offset;
            $result['limit'] = $limit;
            $result['has_more'] = $result['total'] > ($offset + $limit);

            Log::info('Spotify search successful', [
                'type' => $type,
                'offset' => $offset,
                'returned_count' => count($result[$type . 's'] ?? []),
                'total' => $result['total'],
                'has_more' => $result['has_more'],
            ]);

            return $this->success($result);

        } catch (\Exception $e) {
            Log::error('Spotify search error: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->error('Failed to search Spotify: ' . $e->getMessage(), [], 500);
        }
    }

    protected function formatResponse(array $response, string $type): array
    {
        switch ($type) {
            case 'artist':
                return $this->formatArtists($response);
            case 'track':
                return $this->formatTracks($response);
            case 'album':
                return $this->formatAlbums($response);
            case 'playlist':
                return $this->formatPlaylists($response);
            default:
                return $this->emptyResponse($type);
        }
    }

    protected function formatArtists(array $response): array
    {
        if (!isset($response['artists'])) {
            return [
                'artists' => [],
                'total' => 0,
            ];
        }

        $artists = collect($response['artists']['items'] ?? [])->map(function ($artist) {
            return [
                'id' => $artist['id'] ?? null,
                'name' => $artist['name'] ?? 'Unknown',
                'image' => $artist['images'][0]['url'] ?? null,
                'spotify_url' => $artist['external_urls']['spotify'] ?? null,
                'followers' => $artist['followers']['total'] ?? 0,
                'popularity' => $artist['popularity'] ?? 0,
                'genres' => $artist['genres'] ?? [],
            ];
        })->toArray();

        return [
            'artists' => $artists,
            'total' => $response['artists']['total'] ?? count($artists),
        ];
    }

    protected function formatTracks(array $response): array
    {
        if (!isset($response['tracks'])) {
            return [
                'tracks' => [],
                'total' => 0,
            ];
        }

        $tracks = collect($response['tracks']['items'] ?? [])->map(function ($track) {
            return [
                'id' => $track['id'] ?? null,
                'name' => $track['name'] ?? 'Unknown',
                'image' => $track['album']['images'][0]['url'] ?? null,
                'spotify_url' => $track['external_urls']['spotify'] ?? null,
                'artists' => collect($track['artists'] ?? [])->map(fn($a) => $a['name'])->toArray(),
                'album' => $track['album']['name'] ?? '',
                'duration_ms' => $track['duration_ms'] ?? 0,
                'popularity' => $track['popularity'] ?? 0,
                'preview_url' => $track['preview_url'] ?? null,
            ];
        })->toArray();

        return [
            'tracks' => $tracks,
            'total' => $response['tracks']['total'] ?? count($tracks),
        ];
    }

    protected function formatAlbums(array $response): array
    {
        if (!isset($response['albums'])) {
            return [
                'albums' => [],
                'total' => 0,
            ];
        }

        $albums = collect($response['albums']['items'] ?? [])->map(function ($album) {
            return [
                'id' => $album['id'] ?? null,
                'name' => $album['name'] ?? 'Unknown',
                'image' => $album['images'][0]['url'] ?? null,
                'spotify_url' => $album['external_urls']['spotify'] ?? null,
                'artists' => collect($album['artists'] ?? [])->map(fn($a) => $a['name'])->toArray(),
                'release_date' => $album['release_date'] ?? '',
                'total_tracks' => $album['total_tracks'] ?? 0,
                'album_type' => $album['album_type'] ?? 'album',
            ];
        })->toArray();

        return [
            'albums' => $albums,
            'total' => $response['albums']['total'] ?? count($albums),
        ];
    }

    protected function formatPlaylists(array $response): array
    {
        if (!isset($response['playlists'])) {
            return [
                'playlists' => [],
                'total' => 0,
            ];
        }

        $playlists = collect($response['playlists']['items'] ?? [])->map(function ($playlist) {
            return [
                'id' => $playlist['id'] ?? null,
                'name' => $playlist['name'] ?? 'Unknown',
                'image' => $playlist['images'][0]['url'] ?? null,
                'spotify_url' => $playlist['external_urls']['spotify'] ?? null,
                'owner' => $playlist['owner']['display_name'] ?? 'Unknown',
                'description' => $playlist['description'] ?? '',
                'total_tracks' => $playlist['tracks']['total'] ?? 0,
                'public' => $playlist['public'] ?? false,
            ];
        })->toArray();

        return [
            'playlists' => $playlists,
            'total' => $response['playlists']['total'] ?? count($playlists),
        ];
    }

    protected function emptyResponse(string $type): array
    {
        $key = $type . 's';
        return [
            $key => [],
            'total' => 0,
        ];
    }
}

