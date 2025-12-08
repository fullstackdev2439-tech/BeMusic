<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            // Audio metadata fields
            if (!Schema::hasColumn('tracks', 'genre')) {
                $table->string('genre')->nullable()->after('image');
            }
            if (!Schema::hasColumn('tracks', 'year')) {
                $table->string('year', 10)->nullable()->after('genre');
            }
            if (!Schema::hasColumn('tracks', 'bitrate')) {
                $table->string('bitrate', 50)->nullable()->after('year');
            }
            if (!Schema::hasColumn('tracks', 'sample_rate')) {
                $table->string('sample_rate', 50)->nullable()->after('bitrate');
            }
            if (!Schema::hasColumn('tracks', 'channels')) {
                $table->tinyInteger('channels')->unsigned()->nullable()->after('sample_rate');
            }
            if (!Schema::hasColumn('tracks', 'channel_mode')) {
                $table->string('channel_mode', 50)->nullable()->after('channels');
            }
            if (!Schema::hasColumn('tracks', 'format')) {
                $table->string('format', 50)->nullable()->after('channel_mode');
            }
            if (!Schema::hasColumn('tracks', 'codec')) {
                $table->string('codec', 100)->nullable()->after('format');
            }
            if (!Schema::hasColumn('tracks', 'encoder')) {
                $table->string('encoder')->nullable()->after('codec');
            }
            if (!Schema::hasColumn('tracks', 'comment')) {
                $table->text('comment')->nullable()->after('encoder');
            }
            if (!Schema::hasColumn('tracks', 'album_artist')) {
                $table->string('album_artist')->nullable()->after('comment');
            }
            if (!Schema::hasColumn('tracks', 'file_size')) {
                $table->bigInteger('file_size')->unsigned()->nullable()->after('album_artist');
            }
            if (!Schema::hasColumn('tracks', 'original_filename')) {
                $table->string('original_filename')->nullable()->after('file_size');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            $columns = [
                'genre', 'year', 'bitrate', 'sample_rate', 'channels',
                'channel_mode', 'format', 'codec', 'encoder', 'comment',
                'album_artist', 'file_size', 'original_filename'
            ];
            
            foreach ($columns as $column) {
                if (Schema::hasColumn('tracks', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};

