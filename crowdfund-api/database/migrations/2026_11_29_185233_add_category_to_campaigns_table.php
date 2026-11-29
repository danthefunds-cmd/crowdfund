<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A fund's category (see Campaign::CATEGORIES), used to filter Browse funds. Existing funds become "other". */
    public function up(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            $table->string('category', 30)->default('other')->after('title')->index();
        });
    }

    public function down(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            $table->dropColumn('category');
        });
    }
};
