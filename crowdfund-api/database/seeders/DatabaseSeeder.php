<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // User::factory(10)->create();

        $user = User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'phone' => '+220 871 234 567',
        ]);

        // Example 9-digit numbers (87 Africell, 83 QCell), so this user can start a fund.
        $user->paymentNumbers()->createMany([
            ['method' => 'wave', 'number' => '+220 871 234 567'],
            ['method' => 'afrimoney', 'number' => '+220 871 234 567'],
            ['method' => 'qmoney', 'number' => '+220 831 234 567'],
        ]);
    }
}
