<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Donors now pay the fund owner's own number. Keep a copy of the number
     * the donor was shown, so a later change to the owner's numbers doesn't
     * change where an old donation was sent. Null for older donations, which
     * went to the platform number.
     */
    public function up(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            $table->string('recipient_number', 30)->nullable()->after('payment_method');
        });
    }

    public function down(): void
    {
        Schema::table('donations', function (Blueprint $table) {
            $table->dropColumn('recipient_number');
        });
    }
};
