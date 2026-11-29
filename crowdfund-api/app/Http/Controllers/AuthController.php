<?php

namespace App\Http\Controllers;

use App\Http\Middleware\EnsureNotSuspended;
use App\Models\User;
use App\Support\GambianPhone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Sign up / log in for regular users (needed e.g. to report a fund). */
class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)],
            'phone' => ['nullable', 'string', 'max:30'],
        ], [
            'email.unique' => 'An account with this email already exists. Try logging in.',
        ]);

        $data['phone'] = $this->phone($data['phone'] ?? null);

        $user = User::create($data); // is_admin / suspended_at are not fillable

        return response()->json($this->session($user), 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['email' => 'Wrong email or password.']);
        }
        abort_if($user->isSuspended(), 403, EnsureNotSuspended::MESSAGE);

        return response()->json($this->session($user));
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json($this->userData($request->user()));
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['ok' => true]);
    }

    private function session(User $user): array
    {
        return [
            'token' => $user->createToken('user', ['*'], now()->addDays(30))->plainTextToken,
            'user' => $this->userData($user),
        ];
    }

    private function userData(User $user): array
    {
        return ['id' => $user->id, 'name' => $user->name, 'email' => $user->email, 'phone' => $user->phone];
    }

    /** Optional Gambian phone number, stored as "+220 123 4567". */
    private function phone(?string $raw): ?string
    {
        if (blank($raw)) {
            return null;
        }

        return GambianPhone::normalize($raw)
            ?? throw ValidationException::withMessages(['phone' => 'Enter a valid Gambian phone number (7 digits, e.g. 7123456).']);
    }
}
