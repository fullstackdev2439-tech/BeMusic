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
            if (Schema::hasColumn('tracks', 'composer')) {
                $table->dropColumn('composer');
            }
            if (Schema::hasColumn('tracks', 'bpm')) {
                $table->dropColumn('bpm');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('tracks', function (Blueprint $table) {
            $table->string('composer')->nullable()->after('comment');
            $table->string('bpm', 20)->nullable()->after('album_artist');
        });
    }
};
