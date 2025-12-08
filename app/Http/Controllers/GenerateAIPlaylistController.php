<?php

namespace App\Http\Controllers;

use App\Models\Playlist;
use Common\Core\BaseController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GenerateAIPlaylistController extends BaseController
{
    /**
     * Generate AI playlist parameters from user description
     */
    public function generate(Request $request)
    {
        $validated = $this->validate($request, [
            'user_prompt' => 'required|string|min:10|max:1000',
            'duration' => 'nullable|string',
        ]);

        try {
            // Get OpenAI API key from config
            $apiKey = config('services.openai.key');
            
            if (!$apiKey) {
                Log::error('OpenAI API key not configured');
                return $this->error('AI service not configured', [], 500);
            }

            Log::info('Validated data', ['validated' => $validated]);
            // Build the user prompt with all provided information
            $userPrompt = $validated['user_prompt'];
            
            if (!empty($validated['duration'])) {
                $userPrompt .= "\nDuration: " . $validated['duration'];
            }

            // System prompt for OpenAI
            $systemPrompt = $this->getSystemPrompt();

            Log::info('Sending request to OpenAI', [
                'user_prompt' => $userPrompt,
            ]);

            // Call OpenAI API
            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $apiKey,
                'Content-Type' => 'application/json',
            ])->timeout(30)->post('https://api.openai.com/v1/chat/completions', [
                'model' => 'gpt-4o-mini',
                'messages' => [
                    [
                        'role' => 'system',
                        'content' => $systemPrompt,
                    ],
                    [
                        'role' => 'user',
                        'content' => $userPrompt,
                    ],
                ],
                'temperature' => 0.3,
                'max_tokens' => 500,
            ]);

            if (!$response->successful()) {
                Log::error('OpenAI API request failed', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return $this->error('Failed to generate playlist parameters', [], 500);
            }

            $responseData = $response->json();
            $aiContent = $responseData['choices'][0]['message']['content'] ?? null;

            if (!$aiContent) {
                Log::error('No content in OpenAI response', [
                    'response' => $responseData,
                ]);
                return $this->error('Invalid response from AI service', [], 500);
            }

            // Parse the JSON response from OpenAI
            $parsedData = json_decode($aiContent, true);

            if (!$parsedData) {
                Log::error('Failed to parse OpenAI JSON response', [
                    'content' => $aiContent,
                ]);
                return $this->error('Invalid AI response format', [], 500);
            }

            // Get popular track IDs (used in more than 4 playlists)
            $popularTrackIds = $this->getPopularTrackIds();

            // Get matching tracks that are NOT in the popular list
            $matchingTracks = $this->getMatchingTracks($parsedData, $popularTrackIds);

            // Filter tracks by target duration and get artist info
            $selectedTracks = $this->selectTracksByDuration($matchingTracks, $parsedData['duration_minutes']);
            
            // Get complete track and artist information
            $playlistData = $this->getTracksWithArtistInfo($selectedTracks);

            // Generate playlist description using OpenAI
            $playlistDescription = $this->generatePlaylistDescription(
                $validated['user_prompt'],
                $validated['duration'],
                $parsedData
            );

            // Log the successful result
            Log::info('AI Playlist Generation Result', [
                'ai_parameters' => $parsedData,
                'popular_track_count' => count($popularTrackIds),
                'matching_track_count' => count($matchingTracks),
                'selected_track_count' => count($selectedTracks),
                'total_duration' => array_sum(array_column($selectedTracks, 'duration')),
                'playlist_description' => $playlistDescription,
            ]);

            return $this->success([
                'parameters' => $parsedData,
                'playlist_tracks' => $playlistData,
                'total_tracks' => count($playlistData),
                'total_duration' => array_sum(array_column($playlistData, 'duration')),
                'playlist_description' => $playlistDescription,
            ]);

        } catch (\Exception $e) {
            Log::error('AI Playlist generation error: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);
            
            return $this->error('Failed to generate playlist: ' . $e->getMessage(), [], 500);
        }
    }

    /**
     * Get the system prompt for OpenAI
     */
    protected function getSystemPrompt(): string
    {
        return <<<'PROMPT'
You are an assistant that analyzes a user's text prompt describing a music playlist they want, and you output a single JSON object that captures their intent.

Your job is NOT to create the playlist or choose tracks.
Your ONLY job is to extract structured data from the user's text.

Always output valid JSON, with double-quoted keys, no comments, and no extra text outside the JSON.

The JSON object MUST have these keys:

- "duration_minutes": integer or null
- "min_bpm": integer or null
- "max_bpm": integer or null
- "genres": array of strings (can be empty)
- "style": string (short summary like "fitness", "relax", "study", etc.)
- "energy_level": one of ["low", "medium", "high", "unspecified"]
- "language": string ("any" if not specified)
- "other_constraints": string with any extra important conditions

Rules and hints:

- If the user says something like "65 mins", "1 hour", "45-minute", convert that to an integer in minutes.
- If the user asks for "more than 130 bpm", set "min_bpm" to 130 and "max_bpm" to null.
- if the user asks for "130 bpm", set the "min_bpm" to 129.5(130-0.5) and "max_bpm"to130.5(130+0.5).
- If they say "between 120 and 135 bpm", set min_bpm = 120 and max_bpm = 135.
- If they say "fast", "high energy", "hardcore", set energy_level = "high".
- If they say "chill", "relaxing", "soft", set energy_level = "low".
- If they mention a specific genre (EDM, pop, hip hop, rock, techno, k-pop, etc.), add it to "genres".
- If they mention context like "for fitness", "for running", "for yoga", "for studying", use that as "style".
- If they mention a language (English, Spanish, Korean, etc.), put that in "language". If unclear, use "any".
- If they say something that doesn't fit into the above fields (e.g. "no explicit lyrics", "female vocalists only"), put it into "other_constraints".

If information is missing, set that field to null (for numbers) or a sensible default, e.g. "any" or "".

Respond with JSON only.

Examples:

User: "65 mins playlist for fitness that all musics are more than 130 bpm"
Output:
{
  "duration_minutes": 65,
  "min_bpm": 130,
  "max_bpm": null,
  "genres": [],
  "style": "fitness",
  "energy_level": "high",
  "language": "any",
  "other_constraints": "all tracks should be above 130 bpm"
}

User: "Make me a 45-minute chill lo-fi playlist for studying, around 90 bpm, only instrumental."
Output:
{
  "duration_minutes": 45,
  "min_bpm": 90,
  "max_bpm": 90,
  "genres": ["lo-fi", "hip hop"],
  "style": "study",
  "energy_level": "low",
  "language": "any",
  "other_constraints": "instrumental only"
}

User: "I need high-energy EDM for a 30 min treadmill run, at least 135 bpm, English songs only."
Output:
{
  "duration_minutes": 30,
  "min_bpm": 135,
  "max_bpm": null,
  "genres": ["edm"],
  "style": "running",
  "energy_level": "high",
  "language": "english",
  "other_constraints": ""
}
PROMPT;
    }

    /**
     * Get track IDs that are used in more than 4 playlists
     */
    protected function getPopularTrackIds(): array
    {
        try {
            // Query playlist_track table to find tracks used more than 4 times
            $popularTracks = DB::table('playlist_track')
                ->select('track_id', DB::raw('COUNT(*) as playlist_count'))
                ->groupBy('track_id')
                ->having('playlist_count', '>', 4)
                ->orderBy('playlist_count', 'desc')
                ->get();

            $trackIds = $popularTracks->pluck('track_id')->toArray();
            
            Log::info('Popular Track IDs (used >4 times)', [
                'total_count' => count($trackIds),
                'track_ids' => $trackIds,
            ]);

            return $trackIds;

        } catch (\Exception $e) {
            Log::error('Failed to get popular track IDs: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Get tracks matching AI parameters, excluding popular tracks
     */
    protected function getMatchingTracks(array $aiParams, array $excludeTrackIds): array
    {
        try {
            // Start query for tracks NOT in the popular list
            $query = DB::table('tracks')
                ->select('id', 'name', 'tempo', 'energy', 'spotify_popularity', 'duration', 'image')
                ->whereNotNull('spotify_id');

            // Exclude popular tracks
            if (!empty($excludeTrackIds)) {
                $query->whereNotIn('id', $excludeTrackIds);
            }

            // Filter by tempo (BPM)
            $minBpm = $aiParams['min_bpm'] ?? null;
            $maxBpm = $aiParams['max_bpm'] ?? null;

            if ($minBpm !== null && $maxBpm !== null) {
                // Both min and max specified
                $query->whereBetween('tempo', [$minBpm, $maxBpm]);
                Log::info('Filtering by tempo range', ['min' => $minBpm, 'max' => $maxBpm]);
            } elseif ($minBpm !== null) {
                // Only min specified
                $query->where('tempo', '>=', $minBpm);
                Log::info('Filtering by min tempo', ['min' => $minBpm]);
            } elseif ($maxBpm !== null) {
                // Only max specified
                $query->where('tempo', '<=', $maxBpm);
                Log::info('Filtering by max tempo', ['max' => $maxBpm]);
            }

            // Filter by energy level
            $energyLevel = $aiParams['energy_level'] ?? 'unspecified';
            switch ($energyLevel) {
                case 'low':
                    $query->whereBetween('energy', [0.0, 0.3]);
                    Log::info('Filtering by energy level: low (0.0-0.3)');
                    break;
                case 'medium':
                    $query->whereBetween('energy', [0.4, 0.7]);
                    Log::info('Filtering by energy level: medium (0.4-0.7)');
                    break;
                case 'high':
                    $query->whereBetween('energy', [0.8, 1.0]);
                    Log::info('Filtering by energy level: high (0.8-1.0)');
                    break;
                case 'unspecified':
                default:
                    // No energy filter
                    Log::info('No energy level filter applied');
                    break;
            }

            // Sort by spotify_popularity (descending - most popular first)
            $query->orderBy('spotify_popularity', 'desc');

            // Limit results to prevent huge data sets
            $query->limit(500);

            $tracks = $query->get();
            
            // Convert tracks to array with all fields including duration
            $tracksArray = $tracks->map(function ($track) {
                return [
                    'id' => $track->id,
                    'name' => $track->name,
                    'tempo' => $track->tempo,
                    'energy' => $track->energy,
                    'spotify_popularity' => $track->spotify_popularity,
                    'duration' => $track->duration,
                    'image' => $track->image,
                ];
            })->toArray();

            Log::info('Matching Tracks Query Result', [
                'filters_applied' => [
                    'min_bpm' => $minBpm,
                    'max_bpm' => $maxBpm,
                    'energy_level' => $energyLevel,
                ],
                'total_matches' => count($tracksArray),
                'sample_tracks' => array_slice($tracksArray, 0, 5),
            ]);

            return $tracksArray;

        } catch (\Exception $e) {
            Log::error('Failed to get matching tracks: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);
            return [];
        }
    }

    /**
     * Select tracks by duration to match target duration (within +10 minutes)
     */
    protected function selectTracksByDuration(array $tracks, ?int $targetDurationMinutes): array
    {
        if (!$targetDurationMinutes || empty($tracks)) {
            return $tracks;
        }

        // Convert target duration from minutes to milliseconds
        $targetDurationMs = $targetDurationMinutes * 60 * 1000;
        $maxDurationMs = ($targetDurationMinutes + 10) * 60 * 1000;

        $selectedTracks = [];
        $currentDuration = 0;

        foreach ($tracks as $track) {
            $trackDuration = $track['duration'] ?? 0;
            
            // Add track if it doesn't exceed max duration
            if ($currentDuration + $trackDuration <= $maxDurationMs) {
                $selectedTracks[] = $track;
                $currentDuration += $trackDuration;

                // Stop if we've reached the target duration range
                if ($currentDuration >= $targetDurationMs && $currentDuration <= $maxDurationMs) {
                    break;
                }
            }
        }

        Log::info('Tracks selected by duration', [
            'target_minutes' => $targetDurationMinutes,
            'target_ms' => $targetDurationMs,
            'max_ms' => $maxDurationMs,
            'actual_ms' => $currentDuration,
            'actual_minutes' => round($currentDuration / 60000, 2),
            'tracks_selected' => count($selectedTracks),
        ]);

        return $selectedTracks;
    }

    /**
     * Get complete track and artist information
     */
    protected function getTracksWithArtistInfo(array $selectedTracks): array
    {
        if (empty($selectedTracks)) {
            return [];
        }

        $trackIds = array_column($selectedTracks, 'id');

        try {
            // Get tracks with artists from database
            $tracksWithArtists = DB::table('tracks')
                ->select(
                    'tracks.id',
                    'tracks.name as track_name',
                    'tracks.image as track_image',
                    'tracks.duration',
                    'tracks.tempo'
                )
                ->whereIn('tracks.id', $trackIds)
                ->get();

            // Get artists for each track
            $result = [];
            foreach ($tracksWithArtists as $track) {
                // Get artists for this track from artist_track table
                $artists = DB::table('artist_track')
                    ->join('artists', 'artists.id', '=', 'artist_track.artist_id')
                    ->where('artist_track.track_id', $track->id)
                    ->select('artists.id', 'artists.name as artist_name', 'artists.image_small as artist_image')
                    ->get();

                $result[] = [
                    'track_id' => $track->id,
                    'track_name' => $track->track_name,
                    'track_image' => $track->track_image,
                    'duration' => $track->duration,
                    'tempo' => $track->tempo,
                    'artists' => $artists->map(function ($artist) {
                        return [
                            'id' => $artist->id,
                            'name' => $artist->artist_name,
                            'image' => $artist->artist_image,
                        ];
                    })->toArray(),
                ];
            }

            Log::info('Tracks with artist info retrieved', [
                'track_count' => count($result),
                'sample' => array_slice($result, 0, 2),
            ]);

            return $result;

        } catch (\Exception $e) {
            Log::error('Failed to get tracks with artist info: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);
            return [];
        }
    }

    /**
     * Create a playlist with AI-generated tracks
     */
    public function createPlaylist(Request $request)
    {
        $validated = $this->validate($request, [
            'name' => 'required|string|min:1|max:255',
            'description' => 'nullable|string',
            'public' => 'boolean',
            'collaborative' => 'boolean',
            'image' => 'nullable|string',
            'trackIds' => 'required|array|min:1',
            'trackIds.*' => 'required|integer|exists:tracks,id',
        ]);

        try {
            DB::beginTransaction();

            $userId = $request->user()->id;

            Log::info('Creating AI-generated playlist', [
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'public' => $validated['public'] ?? true,
                'collaborative' => $validated['collaborative'] ?? false,
                'image' => $validated['image'] ?? null,
                'owner_id' => $userId,
                'track_count' => count($validated['trackIds']),
            ]);

            // Create playlist
            Playlist::unguard();
            $playlist = Playlist::create([
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'public' => $validated['public'] ?? true,
                'collaborative' => $validated['collaborative'] ?? false,
                'image' => $validated['image'] ?? null,
                'owner_id' => $userId,
            ]);

            // Attach tracks to playlist (playlist_track table)
            foreach ($validated['trackIds'] as $index => $trackId) {
                DB::table('playlist_track')->insert([
                    'playlist_id' => $playlist->id,
                    'track_id' => $trackId,
                    'position' => $index + 1,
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

            Log::info('Successfully created AI-generated playlist', [
                'playlist_id' => $playlist->id,
                'track_count' => count($validated['trackIds']),
            ]);

            return $this->success([
                'playlist' => $playlist,
                'tracksAdded' => count($validated['trackIds']),
            ]);

        } catch (\Exception $e) {
            DB::rollBack();
            
            Log::error('Failed to create AI-generated playlist: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->error('Failed to create playlist: ' . $e->getMessage(), [], 500);
        }
    }

    /**
     * Generate a playlist description using OpenAI based on user prompt and parameters
     */
    protected function generatePlaylistDescription(string $userPrompt, ?string $duration, array $aiParams): string
    {
        try {
            $apiKey = config('services.openai.key');
            
            if (!$apiKey) {
                Log::warning('OpenAI API key not configured for description generation');
                return 'A curated playlist based on your preferences.';
            }

            // Build context from AI parameters
            $context = "User request: {$userPrompt}";
            
            if ($duration) {
                $context .= "\nPlaylist duration: {$duration}";
            }
            
            if (!empty($aiParams['genres'])) {
                $context .= "\nGenres: " . implode(', ', $aiParams['genres']);
            }
            
            if (!empty($aiParams['style'])) {
                $context .= "\nStyle: {$aiParams['style']}";
            }
            
            if (!empty($aiParams['energy_level']) && $aiParams['energy_level'] !== 'unspecified') {
                $context .= "\nEnergy level: {$aiParams['energy_level']}";
            }

            $systemPrompt = <<<PROMPT
You are a music curator creating engaging playlist descriptions.
Generate a concise, appealing description for a music playlist (2-3 sentences max).
The description should be inviting and capture the mood/purpose of the playlist.
Do not use quotation marks around the description.
Make it sound natural and engaging.
PROMPT;

            $userPromptForDescription = <<<PROMPT
Create a playlist description based on:
{$context}

Generate only the description text, nothing else.
PROMPT;

            Log::info('Generating playlist description with OpenAI', [
                'user_prompt' => $userPrompt,
                'duration' => $duration,
            ]);

            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $apiKey,
                'Content-Type' => 'application/json',
            ])->timeout(30)->post('https://api.openai.com/v1/chat/completions', [
                'model' => 'gpt-4o-mini',
                'messages' => [
                    [
                        'role' => 'system',
                        'content' => $systemPrompt,
                    ],
                    [
                        'role' => 'user',
                        'content' => $userPromptForDescription,
                    ],
                ],
                'temperature' => 0.7,
                'max_tokens' => 150,
            ]);

            if (!$response->successful()) {
                Log::error('OpenAI API request failed for description generation', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return 'A curated playlist based on your preferences.';
            }

            $responseData = $response->json();
            $description = $responseData['choices'][0]['message']['content'] ?? null;

            if (!$description) {
                Log::error('No content in OpenAI response for description');
                return 'A curated playlist based on your preferences.';
            }

            // Clean up the description
            $description = trim($description);
            $description = trim($description, '"\'');

            Log::info('Generated playlist description', [
                'description' => $description,
            ]);

            return $description;

        } catch (\Exception $e) {
            Log::error('Failed to generate playlist description: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);
            return 'A curated playlist based on your preferences.';
        }
    }
}
