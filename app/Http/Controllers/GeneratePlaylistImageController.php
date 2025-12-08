<?php

namespace App\Http\Controllers;

use Common\Core\BaseController;
use Common\Files\Actions\CreateFileEntry;
use Common\Files\Actions\StoreFile;
use Common\Files\FileEntry;
use Common\Files\FileEntryPayload;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class GeneratePlaylistImageController extends BaseController
{
    public function generate(Request $request)
    {
        $validated = $this->validate($request, [
            'description' => 'required|string|min:3|max:500',
        ]);

        $openaiKey = config('services.openai.key');

        if (!$openaiKey) {
            return $this->error('OpenAI API key is not configured', [], 500);
        }

        try {
            // Call OpenAI DALL-E API to generate image with base64 response
            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $openaiKey,
                'Content-Type' => 'application/json',
            ])->timeout(60)->post('https://api.openai.com/v1/images/generations', [
                'model' => 'dall-e-3',
                'prompt' => "Create a vibrant, artistic album/playlist cover image for: {$validated['description']}. Style: modern, colorful, music-themed, abstract art.",
                'n' => 1,
                'size' => '1024x1024',
                'quality' => 'standard',
                'response_format' => 'b64_json', // Request base64 format
            ]);

            if (!$response->successful()) {
                Log::error('OpenAI API Error:', [
                    'status' => $response->status(),
                    'body' => $response->body()
                ]);
                return $this->error(
                    'Failed to generate image: ' . $response->body(),
                    [],
                    $response->status()
                );
            }

            // Get base64 image data from response
            $base64Image = $response->json('data.0.b64_json');
            
            if (!$base64Image) {
                Log::error('No base64 image data in response:', ['response' => $response->json()]);
                return $this->error('No image data received from OpenAI', [], 500);
            }

            Log::info('Generated image base64 length:', ['length' => strlen($base64Image)]);

            // Decode base64 image content
            $imageContent = base64_decode($base64Image);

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

            Log::info('Image saved successfully:', [
                'file_id' => $fileEntry->id,
                'url' => $fileEntry->url
            ]);

            return $this->success([
                'image' => [
                    'url' => $fileEntry->url,
                    'id' => $fileEntry->id,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to generate image:', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            return $this->error(
                'Failed to generate image: ' . $e->getMessage(),
                [],
                500
            );
        }
    }
}

