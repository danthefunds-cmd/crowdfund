<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            // The donor's account when they donated while logged in; null for guest donations.
            $table->foreignId('user_id')->nullable()->after('campaign_id')->constrained()->nullOnDelete();
            $table->index(['payment_method', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            $table->dropIndex(['payment_method', 'status']);
            $table->dropConstrainedForeignId('user_id');
        });
    }
};
