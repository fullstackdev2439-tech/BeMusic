<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            // Features between 0-1 need high precision for very small values like 0.0000954
            $table->decimal('danceability', 10, 8)->nullable()->change();
            $table->decimal('energy', 10, 8)->nullable()->change();
            $table->decimal('speechiness', 10, 8)->nullable()->change();
            $table->decimal('acousticness', 10, 8)->nullable()->change();
            $table->decimal('instrumentalness', 10, 8)->nullable()->change();
            $table->decimal('liveness', 10, 8)->nullable()->change();
            $table->decimal('valence', 10, 8)->nullable()->change();
            // Tempo can be up to 300+ BPM with 3 decimal places
            $table->decimal('tempo', 8, 3)->nullable()->change();
            // Loudness is typically -60 to 0 dB with 3 decimal places
            $table->decimal('loudness', 8, 3)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            $table->decimal('danceability', 5, 3)->nullable()->change();
            $table->decimal('energy', 5, 3)->nullable()->change();
            $table->decimal('speechiness', 5, 3)->nullable()->change();
            $table->decimal('acousticness', 5, 3)->nullable()->change();
            $table->decimal('instrumentalness', 5, 3)->nullable()->change();
            $table->decimal('liveness', 5, 3)->nullable()->change();
            $table->decimal('valence', 5, 3)->nullable()->change();
            $table->decimal('tempo', 6, 3)->nullable()->change();
            $table->decimal('loudness', 6, 3)->nullable()->change();
        });
    }
};

