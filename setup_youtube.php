<?php
/**
 * YouTube API Setup Script
 * 
 * Usage: php setup_youtube.php YOUR_API_KEY_HERE
 * 
 * Get your API key from: https://console.cloud.google.com/
 * 1. Create/select project
 * 2. Enable "YouTube Data API v3"
 * 3. Create credentials -> API Key
 */

if ($argc < 2) {
    echo "Usage: php setup_youtube.php YOUR_YOUTUBE_API_KEY\n";
    echo "\nTo get a YouTube API key:\n";
    echo "1. Go to https://console.cloud.google.com/\n";
    echo "2. Create a project (or select existing)\n";
    echo "3. Enable 'YouTube Data API v3'\n";
    echo "4. Go to Credentials -> Create Credentials -> API Key\n";
    echo "5. Run this script with your API key\n";
    exit(1);
}

$apiKey = $argv[1];

require 'vendor/autoload.php';
$app = require_once 'bootstrap/app.php';
$app->make('Illuminate\Contracts\Console\Kernel')->bootstrap();

echo "Setting up YouTube API...\n\n";

// Test the API key first
echo "Testing API key...\n";
try {
    $response = \Illuminate\Support\Facades\Http::withHeaders(['Referer' => url('')])
        ->get('https://www.googleapis.com/youtube/v3/search', [
            'q' => 'test',
            'key' => $apiKey,
            'part' => 'snippet',
            'maxResults' => 1,
            'type' => 'video',
        ]);
    
    if ($response->status() !== 200) {
        $error = $response->json();
        echo "ERROR: Invalid API key or API not enabled!\n";
        echo "Response: " . json_encode($error, JSON_PRETTY_PRINT) . "\n";
        exit(1);
    }
    echo "API key is valid!\n\n";
} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}

// Save to database
echo "Saving settings to database...\n";

// Add API key
DB::table('settings')->updateOrInsert(
    ['name' => 'youtube_api_key'],
    ['value' => $apiKey]
);

// Set search method to API
DB::table('settings')->updateOrInsert(
    ['name' => 'youtube.search_method'],
    ['value' => 'api']
);

echo "\nDone! YouTube API is now configured.\n";
echo "Search method set to: api\n";

// Clear cache
echo "\nClearing cache...\n";
\Artisan::call('cache:clear');
echo "Cache cleared!\n";

echo "\n=== YouTube is now ready to use! ===\n";
echo "Try playing a track to test.\n";

