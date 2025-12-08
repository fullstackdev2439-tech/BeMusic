<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            $table->decimal('danceability', 5, 3)->nullable()->after('spotify_id');
            $table->decimal('energy', 5, 3)->nullable()->after('danceability');
            $table->decimal('speechiness', 5, 3)->nullable()->after('energy');
            $table->decimal('acousticness', 5, 3)->nullable()->after('speechiness');
            $table->decimal('instrumentalness', 5, 3)->nullable()->after('acousticness');
            $table->decimal('liveness', 5, 3)->nullable()->after('instrumentalness');
            $table->decimal('valence', 5, 3)->nullable()->after('liveness');
            $table->decimal('tempo', 6, 3)->nullable()->after('valence');
            $table->decimal('loudness', 6, 3)->nullable()->after('tempo');
        });
    }

    public function down(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            $table->dropColumn([
                'danceability',
                'energy',
                'speechiness',
                'acousticness',
                'instrumentalness',
                'liveness',
                'valence',
                'tempo',
                'loudness',
            ]);
        });
    }
};

