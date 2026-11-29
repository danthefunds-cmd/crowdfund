<?php

namespace App\Http\Controllers;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Payments\PaymentMethod;
use App\Payments\PaymentMethods;
use App\Rules\GambianMobile;
use App\Support\GambianPhone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** "My account": the logged-in user's details and their own mobile-money numbers. */
class AccountController extends Controller
{
    public function __construct(private readonly PaymentMethods $methods) {}

    public function show(Request $request): JsonResponse
    {
        return response()->json($this->present($request));
    }

    /**
     * Save numbers, e.g. {"wave": "871234567", "afrimoney": "", "qmoney": "+220 831 234 567"}.
     * Numbers must be 9-digit Gambian mobile numbers (87 / 83 / 86).
     * An empty value removes that number. Unknown methods are ignored.
     */
    public function updateNumbers(Request $request): JsonResponse
    {
        $request->validate(
            collect($this->methods->all())
                ->mapWithKeys(fn (PaymentMethod $m, $key) => [$key => ['nullable', 'string', 'max:30', new GambianMobile("{$m->label()} number")]])
                ->all()
        );

        $user = $request->user();
        $normalized = [];

        foreach ($this->methods->keys() as $key) {
            if (! $request->exists($key)) {
                continue; // not sent: leave as is
            }
            $raw = trim((string) $request->input($key));
            $normalized[$key] = $raw === '' ? null : GambianPhone::normalize($raw);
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
            'phone' => ['nullable', 'string', 'max:30', new GambianMobile],
        ]);

        $phone = filled($data['phone'] ?? null) ? GambianPhone::normalize($data['phone']) : null;

        $request->user()->update(['name' => trim($data['name']), 'phone' => $phone]);

        return response()->json($this->present($request));
    }

    private function present(Request $request): array
    {
        $user = $request->user();
        $saved = $user->paymentNumbers()->pluck('number', 'method');

        return [
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                // Saved before the 9-digit switch: must be updated.
                'phone_needs_update' => $user->phone !== null && ! GambianPhone::isCurrent($user->phone),
            ],
            'payment_numbers' => array_values(array_map(fn (PaymentMethod $m) => [
                'method' => $m->key(),
                'label' => $m->label(),
                'number' => $saved[$m->key()] ?? null,
                // An old 7-digit number: not offered to donors until it's updated.
                'needs_update' => isset($saved[$m->key()]) && ! GambianPhone::isCurrent($saved[$m->key()]),
            ], $this->methods->all())),
        ];
    }
}
