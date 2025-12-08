<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SearchQueryParser
{
    /**
     * Parse natural language search query using OpenAI
     * 
     * @param string $query Natural language query like "130BPM pop music", "High Energy music", etc.
     * @return array Parsed search parameters
     */
    public function parseQuery(string $query): array
    {
        $apiKey = config('services.openai.key');
        
        if (!$apiKey) {
            Log::warning('OpenAI API key not configured, using simple keyword search');
            return $this->fallbackParse($query);
        }

        try {
            $prompt = $this->buildPrompt($query);
            
            $response = Http::timeout(15)
                ->withHeaders([
                    'Authorization' => 'Bearer ' . $apiKey,
                    'Content-Type' => 'application/json',
                ])
                ->post('https://api.openai.com/v1/chat/completions', [
                    'model' => 'gpt-4o-mini',
                    'messages' => [
                        [
                            'role' => 'system',
                            'content' => 'You are a music search query parser. Extract structured search parameters from natural language queries. Always respond with valid JSON only, no additional text.',
                        ],
                        [
                            'role' => 'user',
                            'content' => $prompt,
                        ],
                    ],
                    'temperature' => 0.3,
                    'max_tokens' => 500,
                ]);

            if (!$response->successful()) {
                Log::error('OpenAI API error', ['response' => $response->body()]);
                return $this->fallbackParse($query);
            }

            $result = $response->json();
            $content = $result['choices'][0]['message']['content'] ?? null;

            if (!$content) {
                Log::warning('Empty OpenAI response');
                return $this->fallbackParse($query);
            }

            // Parse JSON response
            $parsed = json_decode($content, true);
            
            if (!$parsed) {
                Log::warning('Failed to parse OpenAI JSON response', ['content' => $content]);
                return $this->fallbackParse($query);
            }

            Log::info('Parsed search query', [
                'original' => $query,
                'parsed' => $parsed,
            ]);

            return $this->normalizeParameters($parsed, $query);

        } catch (\Exception $e) {
            Log::error('Error parsing search query with OpenAI: ' . $e->getMessage());
            return $this->fallbackParse($query);
        }
    }

    /**
     * Build the OpenAI prompt for query parsing
     */
    protected function buildPrompt(string $query): string
    {
        return <<<PROMPT
Parse this music search query and extract search parameters. Return ONLY valid JSON with these fields:

{
  "keywords": "main search keywords (artist name, song name, etc.)",
  "bpm": {
    "min": null or number,
    "max": null or number,
    "exact": null or number
  },
  "genre": "genre name or null",
  "energy": "high/medium/low or null",
  "duration": {
    "min": null or seconds,
    "max": null or seconds
  },
  "year": {
    "min": null or year,
    "max": null or year
  },
  "mood": "mood descriptor or null",
  "popularity": "high/medium/low or null"
}

Examples:
Query: "130BPM pop music"
Response: {"keywords": "pop music", "bpm": {"exact": 130}, "genre": "pop"}

Query: "High Energy music"
Response: {"keywords": "music", "energy": "high"}

Query: "5 minute songs"
Response: {"keywords": "songs", "duration": {"min": 270, "max": 330}}

Query: "2020s pop hits"
Response: {"keywords": "pop hits", "genre": "pop", "year": {"min": 2020, "max": 2029}, "popularity": "high"}

Query: "slow romantic songs"
Response: {"keywords": "romantic songs", "mood": "romantic", "energy": "low", "bpm": {"max": 100}}

Now parse this query:
"{$query}"

Respond with ONLY the JSON object, no other text.
PROMPT;
    }

    /**
     * Normalize parsed parameters
     */
    protected function normalizeParameters(array $parsed, string $originalQuery): array
    {
        return [
            'original_query' => $originalQuery,
            'keywords' => $parsed['keywords'] ?? $originalQuery,
            'bpm' => [
                'min' => $parsed['bpm']['min'] ?? null,
                'max' => $parsed['bpm']['max'] ?? null,
                'exact' => $parsed['bpm']['exact'] ?? null,
            ],
            'genre' => $parsed['genre'] ?? null,
            'energy' => $parsed['energy'] ?? null,
            'duration' => [
                'min' => $parsed['duration']['min'] ?? null,
                'max' => $parsed['duration']['max'] ?? null,
            ],
            'year' => [
                'min' => $parsed['year']['min'] ?? null,
                'max' => $parsed['year']['max'] ?? null,
            ],
            'mood' => $parsed['mood'] ?? null,
            'popularity' => $parsed['popularity'] ?? null,
        ];
    }

    /**
     * Fallback parsing when OpenAI is not available
     * Simple keyword extraction and pattern matching
     */
    protected function fallbackParse(string $query): array
    {
        $params = [
            'original_query' => $query,
            'keywords' => $query,
            'bpm' => ['min' => null, 'max' => null, 'exact' => null],
            'genre' => null,
            'energy' => null,
            'duration' => ['min' => null, 'max' => null],
            'year' => ['min' => null, 'max' => null],
            'mood' => null,
            'popularity' => null,
        ];

        // Extract BPM
        if (preg_match('/(\d+)\s*bpm/i', $query, $matches)) {
            $params['bpm']['exact'] = (int) $matches[1];
        }

        // Extract duration (minutes)
        if (preg_match('/(\d+)\s*min/i', $query, $matches)) {
            $minutes = (int) $matches[1];
            $params['duration']['min'] = ($minutes - 0.5) * 60;
            $params['duration']['max'] = ($minutes + 0.5) * 60;
        }

        // Extract year/decade
        if (preg_match('/(\d{4})s/', $query, $matches)) {
            $decade = (int) $matches[1];
            $params['year']['min'] = $decade;
            $params['year']['max'] = $decade + 9;
        } elseif (preg_match('/(\d{4})/', $query, $matches)) {
            $year = (int) $matches[1];
            $params['year']['min'] = $year;
            $params['year']['max'] = $year;
        }

        // Detect energy level
        if (preg_match('/\b(high|intense|energetic|upbeat)\b/i', $query)) {
            $params['energy'] = 'high';
        } elseif (preg_match('/\b(low|calm|chill|relaxing|slow)\b/i', $query)) {
            $params['energy'] = 'low';
        }

        // Common genres
        $genres = ['pop', 'rock', 'jazz', 'classical', 'hip hop', 'rap', 'edm', 'country', 'r&b', 'soul', 'blues', 'reggae', 'metal'];
        foreach ($genres as $genre) {
            if (stripos($query, $genre) !== false) {
                $params['genre'] = $genre;
                break;
            }
        }

        return $params;
    }
}

