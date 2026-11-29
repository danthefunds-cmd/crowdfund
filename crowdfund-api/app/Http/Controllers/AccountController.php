<?php

namespace App\Http\Controllers;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Payments\PaymentMethod;
use App\Payments\PaymentMethods;
use App\Support\GambianPhone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** "My account": the logged-in user's details and their own mobile-money numbers. */
class AccountController extends Controller
{
    public function __construct(private readonly PaymentMethods $methods) {}

    public function show(Request $request): JsonResponse
    {
        return response()->json($this->present($request));
    }

    /**
     * Save numbers, e.g. {"wave": "7123456", "afrimoney": "", "qmoney": "+220 3456789"}.
     * An empty value removes that number. Unknown methods are ignored.
     */
    public function updateNumbers(Request $request): JsonResponse
    {
        $request->validate(
            collect($this->methods->keys())
                ->mapWithKeys(fn ($key) => [$key => ['nullable', 'string', 'max:30']])
                ->all()
        );

        $user = $request->user();
        $normalized = [];
        $errors = [];

        foreach ($this->methods->all() as $key => $method) {
            if (! $request->exists($key)) {
                continue; // not sent: leave as is
            }
            $raw = trim((string) $request->input($key));
            if ($raw === '') {
                $normalized[$key] = null;

                continue;
            }
            $number = GambianPhone::normalize($raw);
            if ($number === null) {
                $errors[$key] = "Enter a valid Gambian {$method->label()} number (7 digits, e.g. 7123456 or +220 712 3456).";
            } else {
                $normalized[$key] = $number;
            }
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        DB::transaction(function () use ($user, $normalized) {
            foreach ($normalized as $method => $number) {
                if ($number === null) {
                    $user->paymentNumbers()->where('method', $method)->delete();
                } else {
                    $user->paymentNumbers()->updateOrCreate(['method' => $method], ['number' => $number]);
                }
            }
        });

        return response()->json($this->present($request));
    }

    /**
     * Funds this user started, in every status (including pending approval
     * and hidden), newest first. Totals count confirmed donations only;
     * pending_donations_count shows how many still wait for an admin.
     */
    public function funds(Request $request): JsonResponse
    {
        $funds = $request->user()->funds()
            ->withTotals()
            ->withCount(['donations as pending_donations_count' => fn ($q) => $q->where('status', DonationStatus::Pending)])
            ->latest()
            ->latest('id')
            ->get()
            ->map(fn (Campaign $c) => [
                'id' => $c->id,
                'title' => $c->title,
                'category' => $c->category,
                'organizer_name' => $c->organizer_name,
                'goal_amount' => (float) $c->goal_amount,
                'raised_amount' => (float) ($c->raised_amount ?? 0),
                'donations_count' => (int) $c->donations_count,
                'pending_donations_count' => (int) $c->pending_donations_count,
                'image_url' => $c->imageUrl(),
                'status' => $c->status(),
                'created_at' => $c->created_at,
            ]);

        return response()->json($funds);
    }

    /** Update name and (optional) phone. */
    public function updateProfile(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
        ]);

        $phone = null;
        if (filled($data['phone'] ?? null)) {
            $phone = GambianPhone::normalize($data['phone'])
                ?? throw ValidationException::withMessages(['phone' => 'Enter a valid Gambian phone number (7 digits, e.g. 7123456).']);
        }

        $request->user()->update(['name' => trim($data['name']), 'phone' => $phone]);

        return response()->json($this->present($request));
    }

    private function present(Request $request): array
    {
        $user = $request->user();
        $saved = $user->paymentNumbers()->pluck('number', 'method');

        return [
            'user' => ['id' => $user->id, 'name' => $user->name, 'email' => $user->email, 'phone' => $user->phone],
            'payment_numbers' => array_values(array_map(fn (PaymentMethod $m) => [
                'method' => $m->key(),
                'label' => $m->label(),
                'number' => $saved[$m->key()] ?? null,
            ], $this->methods->all())),
        ];
    }
}
