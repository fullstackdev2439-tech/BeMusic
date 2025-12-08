<?php

namespace App\Http\Controllers;

use Common\Core\BaseController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SoundCloudSearchController extends BaseController
{
    // SoundCloud API client_id
    protected string $clientId = 'Tbe9YspsDY5jcNlK6GmSimUxBQeXn8Ho';
    protected string $apiUrl = 'https://api-v2.soundcloud.com';

    /**
     * Search SoundCloud for tracks, playlists, users, or albums
     */
    public function search(Request $request)
    {
        $validated = $this->validate($request, [
            'query' => 'required|string|min:1|max:255',
            'type' => 'nullable|string|in:tracks,playlists,users,albums',
            'limit' => 'nullable|integer|min:1|max:50',
            'offset' => 'nullable|integer|min:0',
        ]);

        try {
            $query = $validated['query'];
            $type = $validated['type'] ?? 'tracks';
            $limit = (int) ($validated['limit'] ?? 20);
            $offset = (int) ($validated['offset'] ?? 0);

            Log::info('Searching SoundCloud', [
                'query' => $query,
                'type' => $type,
                'limit' => $limit,
                'offset' => $offset,
            ]);

            // Build the search URL based on type
            $searchUrl = $this->buildSearchUrl($type, $query, $limit, $offset);
            
            // Make the API request
            $response = Http::timeout(15)->get($searchUrl);

            if (!$response->successful()) {
                Log::warning('SoundCloud API error', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return $this->success($this->emptyResponse($type));
            }

            $data = $response->json();

            if (empty($data)) {
                Log::warning('Empty SoundCloud response', [
                    'query' => $query,
                    'type' => $type,
                    'offset' => $offset,
                ]);
                return $this->success($this->emptyResponse($type));
            }

            // Format results based on type
            $result = $this->formatResponse($data, $type);
            
            // Add pagination info
            $result['offset'] = $offset;
            $result['limit'] = $limit;
            
            // Check for more results
            if (isset($data['next_href'])) {
                $result['has_more'] = true;
                $result['next_href'] = $data['next_href'];
            } else {
                $result['has_more'] = count($data['collection'] ?? []) >= $limit;
            }

            Log::info('SoundCloud search successful', [
                'type' => $type,
                'offset' => $offset,
                'returned_count' => count($result[$type] ?? []),
                'total' => $result['total'],
                'has_more' => $result['has_more'],
            ]);

            return $this->success($result);

        } catch (\Exception $e) {
            Log::error('SoundCloud search error: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->error('Failed to search SoundCloud: ' . $e->getMessage(), [], 500);
        }
    }

    protected function buildSearchUrl(string $type, string $query, int $limit, int $offset): string
    {
        $encodedQuery = urlencode($query);
        
        return "{$this->apiUrl}/search/{$type}?q={$encodedQuery}&client_id={$this->clientId}&limit={$limit}&offset={$offset}";
    }

    protected function formatResponse(array $data, string $type): array
    {
        switch ($type) {
            case 'tracks':
                return $this->formatTracks($data);
            case 'playlists':
                return $this->formatPlaylists($data);
            case 'users':
                return $this->formatUsers($data);
            case 'albums':
                return $this->formatAlbums($data);
            default:
                return $this->emptyResponse($type);
        }
    }

    protected function formatTracks(array $data): array
    {
        $items = $data['collection'] ?? [];
        $total = $data['total_results'] ?? count($items);

        $tracks = collect($items)->map(function ($track) {
            return [
                'id' => $track['id'] ?? null,
                'name' => $track['title'] ?? 'Unknown Track',
                'image' => $this->getArtworkUrl($track['artwork_url'] ?? null),
                'soundcloud_url' => $track['permalink_url'] ?? null,
                'duration_ms' => $track['duration'] ?? 0,
                'playback_count' => $track['playback_count'] ?? 0,
                'likes_count' => $track['likes_count'] ?? 0,
                'user' => [
                    'id' => $track['user']['id'] ?? null,
                    'name' => $track['user']['username'] ?? 'Unknown Artist',
                    'avatar' => $this->getArtworkUrl($track['user']['avatar_url'] ?? null),
                ],
                'genre' => $track['genre'] ?? null,
                'created_at' => $track['created_at'] ?? null,
            ];
        })->filter(fn($track) => $track['id'] !== null)->values()->toArray();

        return [
            'tracks' => $tracks,
            'total' => $total,
        ];
    }

    protected function formatPlaylists(array $data): array
    {
        $items = $data['collection'] ?? [];
        $total = $data['total_results'] ?? count($items);

        $playlists = collect($items)->map(function ($playlist) {
            return [
                'id' => $playlist['id'] ?? null,
                'name' => $playlist['title'] ?? 'Unknown Playlist',
                'image' => $this->getArtworkUrl($playlist['artwork_url'] ?? null),
                'soundcloud_url' => $playlist['permalink_url'] ?? null,
                'track_count' => $playlist['track_count'] ?? 0,
                'likes_count' => $playlist['likes_count'] ?? 0,
                'user' => [
                    'id' => $playlist['user']['id'] ?? null,
                    'name' => $playlist['user']['username'] ?? 'Unknown User',
                    'avatar' => $this->getArtworkUrl($playlist['user']['avatar_url'] ?? null),
                ],
                'description' => $playlist['description'] ?? null,
                'created_at' => $playlist['created_at'] ?? null,
            ];
        })->filter(fn($playlist) => $playlist['id'] !== null)->values()->toArray();

        return [
            'playlists' => $playlists,
            'total' => $total,
        ];
    }

    protected function formatUsers(array $data): array
    {
        $items = $data['collection'] ?? [];
        $total = $data['total_results'] ?? count($items);

        $users = collect($items)->map(function ($user) {
            return [
                'id' => $user['id'] ?? null,
                'name' => $user['username'] ?? 'Unknown User',
                'full_name' => $user['full_name'] ?? null,
                'image' => $this->getArtworkUrl($user['avatar_url'] ?? null),
                'soundcloud_url' => $user['permalink_url'] ?? null,
                'followers_count' => $user['followers_count'] ?? 0,
                'track_count' => $user['track_count'] ?? 0,
                'description' => $user['description'] ?? null,
                'city' => $user['city'] ?? null,
                'country' => $user['country_code'] ?? null,
            ];
        })->filter(fn($user) => $user['id'] !== null)->values()->toArray();

        return [
            'users' => $users,
            'total' => $total,
        ];
    }

    protected function formatAlbums(array $data): array
    {
        $items = $data['collection'] ?? [];
        $total = $data['total_results'] ?? count($items);

        $albums = collect($items)->map(function ($album) {
            return [
                'id' => $album['id'] ?? null,
                'name' => $album['title'] ?? 'Unknown Album',
                'image' => $this->getArtworkUrl($album['artwork_url'] ?? null),
                'soundcloud_url' => $album['permalink_url'] ?? null,
                'track_count' => $album['track_count'] ?? 0,
                'likes_count' => $album['likes_count'] ?? 0,
                'user' => [
                    'id' => $album['user']['id'] ?? null,
                    'name' => $album['user']['username'] ?? 'Unknown Artist',
                    'avatar' => $this->getArtworkUrl($album['user']['avatar_url'] ?? null),
                ],
                'release_date' => $album['release_date'] ?? $album['created_at'] ?? null,
            ];
        })->filter(fn($album) => $album['id'] !== null)->values()->toArray();

        return [
            'albums' => $albums,
            'total' => $total,
        ];
    }

    protected function getArtworkUrl(?string $url): ?string
    {
        if (!$url) {
            return null;
        }
        
        // Replace 'large' with 't500x500' for higher quality images
        return str_replace('large', 't500x500', $url);
    }

    protected function emptyResponse(string $type): array
    {
        return [
            $type => [],
            'total' => 0,
            'offset' => 0,
            'limit' => 20,
            'has_more' => false,
        ];
    }
}

