<?php

namespace App\Http\Controllers;

use Common\Core\BaseController;
use Common\Files\Actions\CreateFileEntry;
use Common\Files\Actions\StoreFile;
use Common\Files\FileEntry;
use Common\Files\FileEntryPayload;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class GeneratePlaylistImageController extends BaseController
{
    public function generate(Request $request)
    {
        $validated = $this->validate($request, [
            'description' => 'required|string|min:3|max:500',
        ]);

        $openaiKey = config('services.openai.key');

        print_r($openaiKey);
        print_r("\n");
        print_r($validated);
        print_r("\n");
        print_r($request->all());
        print_r("\n");
        print_r($request->input('description'));
        print_r("\n");

        if (!$openaiKey) {
            return $this->error('OpenAI API key is not configured', [], 500);
        }

        try {
            // Call OpenAI DALL-E API to generate image
            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $openaiKey,
                'Content-Type' => 'application/json',
            ])->timeout(60)->post('https://api.openai.com/v1/images/generations', [
                'model' => 'dall-e-3',
                'prompt' => "Create a vibrant, artistic album/playlist cover image for: {$validated['description']}. Style: modern, colorful, music-themed, abstract art.",
                'n' => 1,
                'size' => '1024x1024',
                'quality' => 'standard',
            ]);

            if (!$response->successful()) {
                return $this->error(
                    'Failed to generate image: ' . $response->body(),
                    [],
                    $response->status()
                );
            }

            $imageUrl = $response->json('data.0.url');

            // Download the generated image
            $imageContent = Http::timeout(30)->get($imageUrl)->body();

            // Store the image
            $filename = 'ai-playlist-' . Str::random(10) . '.png';
            $payload = new FileEntryPayload([
                'disk' => 'public',
                'diskPrefix' => 'playlist_media',
                'clientName' => $filename,
                'clientMime' => 'image/png',
                'clientSize' => strlen($imageContent),
            ]);

            app(StoreFile::class)->execute($payload, [
                'contents' => $imageContent,
            ]);

            $fileEntry = app(CreateFileEntry::class)->execute($payload);

            return $this->success([
                'image' => [
                    'url' => $fileEntry->url,
                    'id' => $fileEntry->id,
                ],
            ]);
        } catch (\Exception $e) {
            return $this->error(
                'Failed to generate image: ' . $e->getMessage(),
                [],
                500
            );
        }
    }
}

