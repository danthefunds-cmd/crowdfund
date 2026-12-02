<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Online payments (Modem Pay, test mode):
 * - donations.online_reference: our own random reference, sent to Modem Pay in the
 *   payment's metadata and returned in every webhook, so a webhook finds its donation.
 * - donations.online_intent: Modem Pay's intent_secret, to look the payment up later.
 * - payment_webhook_events: one row per webhook event handled, so a repeated delivery
 *   of the same event is recognised and does nothing.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            $table->string('online_reference', 64)->nullable()->unique()->after('transaction_id');
            $table->string('online_intent', 191)->nullable()->after('online_reference');
        });

        Schema::create('payment_webhook_events', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 32);
            // Event name + the provider's payment id, e.g. "charge.succeeded:2341...".
            $table->string('event_key', 191);
            $table->string('event', 64);
            $table->foreignId('donation_id')->nullable()->constrained()->nullOnDelete();
            $table->string('outcome', 32);
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['provider', 'event_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_webhook_events');
        Schema::table('donations', function (Blueprint $table) {
            $table->dropUnique(['online_reference']);
            $table->dropColumn(['online_reference', 'online_intent']);
        });
    }
};
