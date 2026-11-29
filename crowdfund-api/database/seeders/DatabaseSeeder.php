<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * php artisan db:seed
 *
 * Creates (or updates) a test user and an admin. Passwords are never easy:
 * set SEED_USER_PASSWORD / SEED_ADMIN_PASSWORD in .env (at least 12
 * characters, not a common password), or leave them out and a random
 * 20-character password is generated and printed once.
 */
class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    private const MIN_LENGTH = 12;

    private const COMMON = ['password', 'password123', 'password1234', '123456789012', 'qwertyuiop12', 'admin1234567', 'crowdfund123', 'secret-password'];

    public function run(): void
    {
        [$userPassword, $userGenerated] = $this->password('SEED_USER_PASSWORD');
        [$adminPassword, $adminGenerated] = $this->password('SEED_ADMIN_PASSWORD');

        $user = User::updateOrCreate(
            ['email' => 'test@example.com'],
            ['name' => 'Test User', 'password' => $userPassword, 'phone' => '+220 871 234 567'],
        );
        $user->tokens()->delete();

        // Example 9-digit numbers (87 Africell, 83 QCell), so this user can start a fund.
        foreach (['wave' => '+220 871 234 567', 'afrimoney' => '+220 871 234 567', 'qmoney' => '+220 831 234 567'] as $method => $number) {
            $user->paymentNumbers()->updateOrCreate(['method' => $method], ['number' => $number]);
        }

        $adminEmail = strtolower(env('SEED_ADMIN_EMAIL', 'admin@example.com'));
        $admin = User::updateOrCreate(['email' => $adminEmail], ['name' => 'Admin', 'password' => $adminPassword]);
        $admin->forceFill(['is_admin' => true])->save(); // not mass-assignable
        $admin->tokens()->delete();

        $this->report('Test user', 'test@example.com', $userPassword, $userGenerated);
        $this->report('Admin', $adminEmail, $adminPassword, $adminGenerated);
    }

    /** @return array{0: string, 1: bool} the password and whether it was generated */
    private function password(string $envKey): array
    {
        $given = (string) env($envKey, '');

        if ($given === '') {
            return [Str::password(20), true];
        }
        if (mb_strlen($given) < self::MIN_LENGTH || in_array(strtolower($given), self::COMMON, true)) {
            throw new RuntimeException("{$envKey} is too easy: use at least ".self::MIN_LENGTH.' characters and not a common password.');
        }

        return [$given, false];
    }

    private function report(string $label, string $email, string $password, bool $generated): void
    {
        if (! $this->command) {
            return;
        }
        $this->command->info($generated
            ? "{$label}: {$email} / {$password}   (generated: save it now, it is not shown again)"
            : "{$label}: {$email} (password from .env)");
    }
}
