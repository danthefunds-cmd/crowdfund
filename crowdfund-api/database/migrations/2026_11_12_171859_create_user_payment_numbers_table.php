<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A user's own mobile-money numbers, one row per method (wave, afrimoney, qmoney, ...).
        Schema::create('user_payment_numbers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('method', 32);
            $table->string('number', 20);
            $table->timestamps();

            $table->unique(['user_id', 'method']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_payment_numbers');
    }
};
