<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            // The account that started the fund (null for funds created before accounts existed).
            $table->foreignId('user_id')->nullable()->after('id')->constrained()->nullOnDelete();
            // Null = waiting for an admin to approve; not shown publicly until set.
            $table->timestamp('approved_at')->nullable()->after('image_path');
            $table->index(['approved_at', 'hidden_at']);
        });

        // Funds that already existed were live, so keep them live.
        DB::table('campaigns')->whereNull('approved_at')->update(['approved_at' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            $table->dropIndex(['approved_at', 'hidden_at']);
            $table->dropConstrainedForeignId('user_id');
            $table->dropColumn('approved_at');
        });
    }
};
