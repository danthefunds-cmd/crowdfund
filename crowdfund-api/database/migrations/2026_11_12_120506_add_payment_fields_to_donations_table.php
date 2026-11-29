<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            // Nullable only so donations made before this change stay valid;
            // the API requires both for every new donation.
            $table->string('payment_method', 32)->nullable()->after('amount');
            $table->string('transaction_id', 100)->nullable()->after('payment_method');
            $table->string('status', 16)->default('pending')->after('transaction_id');
            $table->timestamp('reviewed_at')->nullable()->after('status');

            $table->unique(['payment_method', 'transaction_id']);
            $table->index(['campaign_id', 'status']);
            $table->index(['status', 'created_at']);
        });

        // Donations recorded before this change were already counted in totals.
        DB::table('donations')->whereNull('payment_method')->update(['status' => 'confirmed']);
    }

    public function down(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            $table->dropUnique(['payment_method', 'transaction_id']);
            $table->dropIndex(['campaign_id', 'status']);
            $table->dropIndex(['status', 'created_at']);
            $table->dropColumn(['payment_method', 'transaction_id', 'status', 'reviewed_at']);
        });
    }
};
