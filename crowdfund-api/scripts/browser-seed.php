<?php
// Wipes and seeds crowdfund_test with made-up data for crowdfund-ui/scripts/browser-check.mjs.
// Refuses to run on any database other than crowdfund_test.
//   DB_DATABASE=crowdfund_test php scripts/browser-seed.php > /tmp/seed.json
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

$db = DB::connection()->getDatabaseName();
if ($db !== 'crowdfund_test') { fwrite(STDERR, "Refusing: database is $db\n"); exit(1); }
Artisan::call('migrate:fresh', ['--force' => true]);

$admin = User::create(['name' => 'Test Admin', 'email' => 'admin@example.test', 'password' => 'browser-admin-1']);
$admin->forceFill(['is_admin' => true])->save();
$noNumbers = User::create(['name' => 'Awa Online', 'email' => 'awa@example.test', 'password' => 'browser-user-1']);
$withWave = User::create(['name' => 'Lamin Wallet', 'email' => 'lamin@example.test', 'password' => 'browser-user-2']);
$withWave->paymentNumbers()->create(['method' => 'wave', 'number' => '+220 871 234 567']);

$make = function (User $owner, string $title, string $cat, int $goal) {
    $f = new Campaign(['title' => $title, 'category' => $cat, 'organizer_name' => $owner->name, 'description' => "Test fund for the browser check.\nNo real money.", 'goal_amount' => $goal]);
    $f->owner()->associate($owner);
    $f->forceFill(['approved_at' => now()])->save();
    return $f;
};
$a = $make($noNumbers, 'Clinic roof (online only)', 'community', 9000);
$b = $make($withWave, 'School fees (Wave and online)', 'education', 15000);
$a->donations()->create(['amount' => 500, 'payment_method' => 'modempay', 'status' => DonationStatus::Confirmed, 'transaction_id' => 'MP-TEST-0001', 'donor_name' => 'Binta']);

echo json_encode([
    'fund_online_only' => $a->id, 'fund_with_wave' => $b->id,
    'owner_session' => ['token' => $noNumbers->createToken('browser')->plainTextToken, 'user' => ['id' => $noNumbers->id, 'name' => $noNumbers->name, 'email' => $noNumbers->email]],
]).PHP_EOL;
