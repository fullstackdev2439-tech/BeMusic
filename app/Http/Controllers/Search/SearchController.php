<?php namespace App\Http\Controllers\Search;

use App\Models\Album;
use App\Models\Artist;
use App\Models\Playlist;
use App\Models\Track;
use App\Models\User;
use App\Services\Providers\ProviderResolver;
use App\Services\Providers\Spotify\SpotifyHttpClient;
use App\Services\SearchQueryParser;
use Common\Core\BaseController;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class SearchController extends BaseController
{
    public function index()
    {
        $defaultModelTypes = [
            Artist::MODEL_TYPE,
            Album::MODEL_TYPE,
            Track::MODEL_TYPE,
            User::MODEL_TYPE,
            Playlist::MODEL_TYPE,
        ];
        $loader = request('loader', 'searchPage');
        $perPage = $loader === 'searchPage' ? 20 : 3;
        $query = request()->route('query') ?: request('query');
        $data = [
            'query' => e($query),
            'results' => [],
            'loader' => $loader,
        ];

        if (request('modelTypes')) {
            $modelTypes = explode(',', request('modelTypes'));
        } else {
            $modelTypes = $defaultModelTypes;
        }

        if ($query) {
            $modelTypes = array_filter($modelTypes, function ($modelType) {
                return Gate::inspect(
                    'index',
                    modelTypeToNamespace($modelType),
                )->allowed();
            });

            $data['results'] = (new ProviderResolver())
                ->get('search')
                ->search($query, request('page') ?? 1, $perPage, $modelTypes);
        }

        // sort data['results'], by key, tracks first, then albums, then artists, playlists, users
        $data['results'] = collect($data['results'])
            ->sortBy(function ($value, $key) {
                return array_search($key, [
                    'tracks',
                    'artists',
                    'albums',
                    'playlists',
                    'users',
                ]);
            })
            ->toArray();

        return $this->renderClientOrApi([
            'pageName' => $loader === 'searchPage' ? 'search-page' : null,
            'data' => $data,
        ]);
    }

    public function searchSingleModelType(string $modelType)
    {
        $this->authorize('index', modelTypeToNamespace($modelType));

        $data = (new ProviderResolver())
            ->get('search')
            ->search(request('query'), request('page'), request('perPage'), [
                $modelType,
            ]);

        return $this->success([
            'pagination' => $data[Str::plural($modelType)]->toArray(),
        ]);
    }

    public function searchAudio(
        int $trackId,
        string $artistName,
        string $trackName,
    ) {
        $this->authorize('index', Track::class);

        $results = (new ProviderResolver())
            ->get('audio_search')
            ->search($trackId, $artistName, $trackName, 1);

        return $this->success(['results' => $results]);
    }

    /**
     * Remove artists that were blocked by admin from search results.
     */
    private function filterOutBlockedArtists(array $results): array
    {
        if ($artists = settings('artists.blocked')) {
            $artists = json_decode($artists);

            if (isset($results['artists'])) {
                foreach ($results['artists'] as $k => $artist) {
                    if ($this->shouldBeBlocked($artist['name'], $artists)) {
                        unset($results['artists'][$k]);
                    }
                }
            }

            if (isset($results['albums'])) {
                foreach ($results['albums'] as $k => $album) {
                    if (isset($album['artists'])) {
                        if (
                            $this->shouldBeBlocked(
                                $album['artists'][0]['name'],
                                $artists,
                            )
                        ) {
                            unset($results['albums'][$k]);
                        }
                    }
                }
            }

            if (isset($results['tracks'])) {
                foreach ($results['tracks'] as $k => $track) {
                    if (isset($track['album']['artists'])) {
                        if (
                            $this->shouldBeBlocked(
                                $track['album']['artists'][0]['name'],
                                $artists,
                            )
                        ) {
                            unset($results['tracks'][$k]);
                        }
                    }
                }
            }
        }

        return $results;
    }

    /**
     * Check if given artist should be blocked.
     */
    private function shouldBeBlocked(string $name, array $toBlock): bool
    {
        foreach ($toBlock as $blockedName) {
            $pattern =
                '/' . str_replace('*', '.*?', strtolower($blockedName)) . '/i';
            if (preg_match($pattern, $name)) {
                return true;
            }
        }
    }

    /**
     * Combined search that returns both local and Spotify results in a single response
     * Uses OpenAI to parse natural language queries for intelligent search
     */
    public function combinedSearch()
    {
        $query = request('query');
        $loader = request('loader', 'search');
        $perPage = $loader === 'searchPage' ? 20 : 3;
        
        $data = [
            'query' => e($query),
            'parsed_params' => null,
            'results' => [],
            'spotify' => [
                'artists' => [],
                'tracks' => [],
                'albums' => [],
                'playlists' => [],
            ],
            'loader' => $loader,
        ];

        if (!$query) {
            return $this->success($data);
        }

        // Parse the query with OpenAI to extract search parameters
        $parser = new SearchQueryParser();
        $parsedParams = $parser->parseQuery($query);
        $data['parsed_params'] = $parsedParams;

        Log::info('Combined search with parsed params', [
            'original' => $query,
            'parsed' => $parsedParams,
        ]);

        // Get local search results with parsed parameters
        $defaultModelTypes = [
            Artist::MODEL_TYPE,
            Album::MODEL_TYPE,
            Track::MODEL_TYPE,
            User::MODEL_TYPE,
            Playlist::MODEL_TYPE,
        ];

        $modelTypes = array_filter($defaultModelTypes, function ($modelType) {
            return Gate::inspect(
                'index',
                modelTypeToNamespace($modelType),
            )->allowed();
        });

        // Use advanced search with parsed parameters for tracks
        if (in_array(Track::MODEL_TYPE, $modelTypes)) {
            $data['results']['tracks'] = $this->searchTracksWithFilters(
                $parsedParams,
                $perPage,
                request('page') ?? 1
            );
        }

        // Use regular search for other types
        $otherModelTypes = array_diff($modelTypes, [Track::MODEL_TYPE]);
        if (!empty($otherModelTypes)) {
            $otherResults = (new ProviderResolver())
                ->get('search')
                ->search($parsedParams['keywords'], request('page') ?? 1, $perPage, $otherModelTypes);
            
            $data['results'] = array_merge($data['results'], $otherResults->toArray());
        }

        // Sort local results
        $data['results'] = collect($data['results'])
            ->sortBy(function ($value, $key) {
                return array_search($key, [
                    'tracks',
                    'artists',
                    'albums',
                    'playlists',
                    'users',
                ]);
            })
            ->toArray();

        // Get Spotify results (3 items each for autocomplete)
        // Using parsed parameters for intelligent Spotify search
        try {
            $spotifyClient = app(SpotifyHttpClient::class);
            $spotifyQuery = $this->buildSpotifyQuery($parsedParams);
            $limit = 3; // 3 items each for autocomplete

            // Search all types at once (more efficient)
            $allTypes = 'artist,track,album,playlist';
            
            try {
                $response = $spotifyClient->get("search?q={$spotifyQuery}&type={$allTypes}&limit={$limit}", 15); // 15 second timeout
                
                if (!empty($response)) {
                    // Process each type from the combined response
                    if (isset($response['artists'])) {
                        $formatted = $this->formatSpotifyArtists($response);
                        $data['spotify']['artists'] = $formatted['artists'] ?? [];
                    }
                    if (isset($response['tracks'])) {
                        $formatted = $this->formatSpotifyTracks($response);
                        $data['spotify']['tracks'] = $formatted['tracks'] ?? [];
                    }
                    if (isset($response['albums'])) {
                        $formatted = $this->formatSpotifyAlbums($response);
                        $data['spotify']['albums'] = $formatted['albums'] ?? [];
                    }
                    if (isset($response['playlists'])) {
                        $formatted = $this->formatSpotifyPlaylists($response);
                        $data['spotify']['playlists'] = $formatted['playlists'] ?? [];
                    }
                }
            } catch (\Exception $e) {
                Log::warning("Spotify search failed: " . $e->getMessage());
                // Continue without Spotify results - don't block the main search
            }
        } catch (\Exception $e) {
            Log::error('Spotify search error in combined search: ' . $e->getMessage());
            // Continue without Spotify results
        }

        return $this->success($data);
    }

    /**
     * Search tracks with advanced filters based on parsed parameters
     */
    protected function searchTracksWithFilters(array $params, int $perPage, int $page): \Illuminate\Contracts\Pagination\Paginator
    {
        $query = Track::with(['album', 'artists']);

        // Keyword search (name, artist name, album name)
        if (!empty($params['keywords'])) {
            $keywords = $params['keywords'];
            $query->where(function ($q) use ($keywords) {
                $q->where('name', 'like', "%{$keywords}%")
                    ->orWhereHas('artists', function ($q) use ($keywords) {
                        $q->where('name', 'like', "%{$keywords}%");
                    })
                    ->orWhereHas('album', function ($q) use ($keywords) {
                        $q->where('name', 'like', "%{$keywords}%");
                    });
            });
        }

        // BPM filter
        if (!empty($params['bpm']['exact'])) {
            $bpm = $params['bpm']['exact'];
            $query->whereBetween('tempo', [$bpm - 5, $bpm + 5]); // Allow 5 BPM tolerance
        } elseif (!empty($params['bpm']['min']) || !empty($params['bpm']['max'])) {
            if (!empty($params['bpm']['min'])) {
                $query->where('tempo', '>=', $params['bpm']['min']);
            }
            if (!empty($params['bpm']['max'])) {
                $query->where('tempo', '<=', $params['bpm']['max']);
            }
        }

        // Duration filter
        if (!empty($params['duration']['min']) || !empty($params['duration']['max'])) {
            if (!empty($params['duration']['min'])) {
                $query->where('duration', '>=', $params['duration']['min'] * 1000); // Convert to milliseconds
            }
            if (!empty($params['duration']['max'])) {
                $query->where('duration', '<=', $params['duration']['max'] * 1000); // Convert to milliseconds
            }
        }

        // Energy filter (using Spotify energy values 0-1)
        if (!empty($params['energy'])) {
            switch ($params['energy']) {
                case 'high':
                    $query->where('energy', '>=', 0.7);
                    break;
                case 'medium':
                    $query->whereBetween('energy', [0.4, 0.7]);
                    break;
                case 'low':
                    $query->where('energy', '<=', 0.4);
                    break;
            }
        }

        // Genre filter
        if (!empty($params['genre'])) {
            $genre = $params['genre'];
            $query->whereHas('genres', function ($q) use ($genre) {
                $q->where('name', 'like', "%{$genre}%");
            });
        }

        // Year filter (using album release date)
        if (!empty($params['year']['min']) || !empty($params['year']['max'])) {
            $query->whereHas('album', function ($q) use ($params) {
                if (!empty($params['year']['min'])) {
                    $q->whereYear('release_date', '>=', $params['year']['min']);
                }
                if (!empty($params['year']['max'])) {
                    $q->whereYear('release_date', '<=', $params['year']['max']);
                }
            });
        }

        // Popularity filter
        if (!empty($params['popularity'])) {
            switch ($params['popularity']) {
                case 'high':
                    $query->where('spotify_popularity', '>=', 70);
                    break;
                case 'medium':
                    $query->whereBetween('spotify_popularity', [40, 70]);
                    break;
                case 'low':
                    $query->where('spotify_popularity', '<=', 40);
                    break;
            }
        }

        // Order by relevance (popularity) and limit
        $query->orderBy('spotify_popularity', 'desc');

        return $query->simplePaginate($perPage, ['*'], 'page', $page);
    }

    /**
     * Build Spotify search query with filters
     */
    protected function buildSpotifyQuery(array $params): string
    {
        $parts = [];

        // Add keywords
        if (!empty($params['keywords'])) {
            $parts[] = urlencode($params['keywords']);
        }

        // Add genre filter
        if (!empty($params['genre'])) {
            $parts[] = 'genre:' . urlencode($params['genre']);
        }

        // Add year filter
        if (!empty($params['year']['min']) && !empty($params['year']['max'])) {
            if ($params['year']['min'] === $params['year']['max']) {
                $parts[] = 'year:' . $params['year']['min'];
            } else {
                $parts[] = 'year:' . $params['year']['min'] . '-' . $params['year']['max'];
            }
        } elseif (!empty($params['year']['min'])) {
            $parts[] = 'year:' . $params['year']['min'] . '-' . (date('Y') + 1);
        }

        return implode('%20', $parts) ?: urlencode($params['original_query']);
    }

    protected function formatSpotifyResponse(array $response, string $type): array
    {
        switch ($type) {
            case 'artist':
                return $this->formatSpotifyArtists($response);
            case 'track':
                return $this->formatSpotifyTracks($response);
            case 'album':
                return $this->formatSpotifyAlbums($response);
            case 'playlist':
                return $this->formatSpotifyPlaylists($response);
            default:
                return [$type . 's' => []];
        }
    }

    protected function formatSpotifyArtists(array $response): array
    {
        if (!isset($response['artists'])) {
            return ['artists' => []];
        }

        $artists = collect($response['artists']['items'] ?? [])->map(function ($artist) {
            return [
                'id' => $artist['id'] ?? null,
                'name' => $artist['name'] ?? 'Unknown',
                'image' => $artist['images'][0]['url'] ?? null,
                'external_url' => $artist['external_urls']['spotify'] ?? null,
                'followers' => $artist['followers']['total'] ?? 0,
                'popularity' => $artist['popularity'] ?? 0,
                'genres' => $artist['genres'] ?? [],
            ];
        })->toArray();

        return ['artists' => $artists];
    }

    protected function formatSpotifyTracks(array $response): array
    {
        if (!isset($response['tracks'])) {
            return ['tracks' => []];
        }

        $tracks = collect($response['tracks']['items'] ?? [])->map(function ($track) {
            return [
                'id' => $track['id'] ?? null,
                'name' => $track['name'] ?? 'Unknown',
                'image' => $track['album']['images'][0]['url'] ?? null,
                'external_url' => $track['external_urls']['spotify'] ?? null,
                'artists' => collect($track['artists'] ?? [])->map(function($a) {
                    return ['name' => $a['name']];
                })->toArray(),
                'album' => $track['album']['name'] ?? '',
                'duration_ms' => $track['duration_ms'] ?? 0,
                'popularity' => $track['popularity'] ?? 0,
                'preview_url' => $track['preview_url'] ?? null,
            ];
        })->toArray();

        return ['tracks' => $tracks];
    }

    protected function formatSpotifyAlbums(array $response): array
    {
        if (!isset($response['albums'])) {
            return ['albums' => []];
        }

        $albums = collect($response['albums']['items'] ?? [])->map(function ($album) {
            return [
                'id' => $album['id'] ?? null,
                'name' => $album['name'] ?? 'Unknown',
                'image' => $album['images'][0]['url'] ?? null,
                'external_url' => $album['external_urls']['spotify'] ?? null,
                'artists' => collect($album['artists'] ?? [])->map(function($a) {
                    return ['name' => $a['name']];
                })->toArray(),
                'release_date' => $album['release_date'] ?? '',
                'total_tracks' => $album['total_tracks'] ?? 0,
                'album_type' => $album['album_type'] ?? 'album',
            ];
        })->toArray();

        return ['albums' => $albums];
    }

    protected function formatSpotifyPlaylists(array $response): array
    {
        if (!isset($response['playlists'])) {
            return ['playlists' => []];
        }

        $playlists = collect($response['playlists']['items'] ?? [])->map(function ($playlist) {
            return [
                'id' => $playlist['id'] ?? null,
                'name' => $playlist['name'] ?? 'Unknown',
                'image' => $playlist['images'][0]['url'] ?? null,
                'external_url' => $playlist['external_urls']['spotify'] ?? null,
                'owner' => $playlist['owner']['display_name'] ?? 'Unknown',
                'description' => $playlist['description'] ?? '',
                'total_tracks' => $playlist['tracks']['total'] ?? 0,
                'public' => $playlist['public'] ?? false,
            ];
        })->toArray();

        return ['playlists' => $playlists];
    }
}
