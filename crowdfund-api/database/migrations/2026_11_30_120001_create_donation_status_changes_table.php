<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Every status change of every donation: who, when, from what, to what. Never edited. */
    public function up(): void
    {
        Schema::create('donation_status_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('donation_id')->constrained()->cascadeOnDelete();
            // The person who made the change; null for the system (e.g. a payment provider).
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('actor', 16); // donor, owner, admin, system
            $table->string('from_status', 16)->nullable(); // null when the donation was created
            $table->string('to_status', 16);
            $table->string('note')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['donation_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('donation_status_changes');
    }
};
