<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            // Nullable only for donations made before this change; the API requires them now.
            $table->string('sender_number', 20)->nullable()->after('recipient_number');
            $table->timestamp('paid_at')->nullable()->after('sender_number');
            // Optional payment screenshot, on the private disk (never public: it shows wallet details).
            $table->string('screenshot_path')->nullable()->after('paid_at');
            $table->foreignId('reviewed_by')->nullable()->after('reviewed_at')->constrained('users')->nullOnDelete();

            // A transaction ID can be used once, whatever the method (was: once per method).
            $table->dropUnique(['payment_method', 'transaction_id']);
            $table->unique('transaction_id');
        });
    }

    public function down(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            $table->dropUnique(['transaction_id']);
            $table->unique(['payment_method', 'transaction_id']);
            $table->dropConstrainedForeignId('reviewed_by');
            $table->dropColumn(['sender_number', 'paid_at', 'screenshot_path']);
        });
    }
};
