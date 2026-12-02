<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    private function register(array $overrides = [])
    {
        return $this->postJson('/api/auth/register', [
            'name' => 'Awa Jallow',
            'email' => 'awa@example.test',
            'password' => 'long-enough-1',
            'password_confirmation' => 'long-enough-1',
            'phone' => '87 123 4567',
            ...$overrides,
        ]);
    }

    public function test_register_creates_an_account_and_returns_a_token(): void
    {
        $this->register()->assertCreated()
            ->assertJsonStructure(['token', 'user' => ['id', 'name', 'email', 'phone']])
            ->assertJsonPath('user.phone', '+220 871 234 567')
            ->assertJsonMissingPath('user.password');

        $user = User::sole();
        $this->assertFalse($user->is_admin);
        $this->assertNotSame('long-enough-1', $user->password); // stored hashed
    }

    public function test_register_validates_its_fields(): void
    {
        $this->register(['email' => 'not-an-email'])->assertJsonValidationErrors('email');
        $this->register(['password' => 'short', 'password_confirmation' => 'short'])->assertJsonValidationErrors('password');
        $this->register(['password_confirmation' => 'different-1'])->assertJsonValidationErrors('password');
        $this->register(['name' => ''])->assertJsonValidationErrors('name');
        $this->register(['phone' => '7123456'])->assertJsonValidationErrors(['phone' => 'Use the new 9-digit number, e.g. 87 XXX XXXX']);
        $this->assertSame(0, User::count());
    }

    public function test_register_refuses_a_second_account_with_the_same_email(): void
    {
        $this->register()->assertCreated();
        $this->register(['phone' => null])->assertJsonValidationErrors(['email' => 'already exists']);
    }

    public function test_register_cannot_make_itself_admin(): void
    {
        $this->register(['is_admin' => true])->assertCreated();
        $this->assertFalse(User::sole()->is_admin);
    }

    public function test_login_with_the_right_password_returns_a_token_that_works(): void
    {
        $this->register()->assertCreated();
        $token = $this->postJson('/api/auth/login', ['email' => 'awa@example.test', 'password' => 'long-enough-1'])
            ->assertOk()->json('token');

        $this->withToken($token)->getJson('/api/auth/me')->assertOk()->assertJsonPath('email', 'awa@example.test');
    }

    public function test_login_with_a_wrong_password_or_unknown_email_fails(): void
    {
        $this->register()->assertCreated();
        $this->postJson('/api/auth/login', ['email' => 'awa@example.test', 'password' => 'wrong-password'])
            ->assertJsonValidationErrors(['email' => 'Wrong email or password.']);
        $this->postJson('/api/auth/login', ['email' => 'nobody@example.test', 'password' => 'long-enough-1'])
            ->assertJsonValidationErrors(['email' => 'Wrong email or password.']);
    }

    public function test_suspended_users_cannot_log_in(): void
    {
        $user = User::factory()->create(['password' => 'long-enough-1']);
        $user->forceFill(['suspended_at' => now()])->save();

        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'long-enough-1'])->assertForbidden();
    }

    public function test_logout_revokes_the_token(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('user')->plainTextToken;

        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();
        $this->assertSame(0, $user->tokens()->count());
    }
}
