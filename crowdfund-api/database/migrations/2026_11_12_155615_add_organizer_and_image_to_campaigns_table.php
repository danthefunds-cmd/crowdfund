<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            // Nullable so funds created before this change stay valid; required for new ones.
            $table->string('organizer_name')->nullable()->after('title');
            $table->string('image_path')->nullable()->after('goal_amount');
        });
    }

    public function down(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            $table->dropColumn(['organizer_name', 'image_path']);
        });
    }
};
