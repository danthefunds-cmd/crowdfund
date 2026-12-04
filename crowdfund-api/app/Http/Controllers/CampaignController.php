<?php

namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use App\Payments\ModemPay;
use App\Payments\PaymentMethod;
use App\Payments\PaymentMethods;
use App\Support\FundImage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CampaignController extends Controller
{
    /** Public list: approved, not hidden; newest first, with confirmed totals. */
    public function index(): JsonResponse
    {
        $campaigns = Campaign::query()
            ->visible()
            ->withTotals()
            ->latest()
            ->get()
            ->map(fn (Campaign $c) => $this->present($c));

        return response()->json($campaigns);
    }

    /** Start a fund (logged-in users only). It waits for admin approval before going public. */
    public function store(Request $request, PaymentMethods $methods): JsonResponse
    {
        // Donors pay the owner's own numbers, so a fund needs at least one number donors can use.
        if (! $methods->usableNumbers($request->user()->paymentNumbers()->pluck('number', 'method'))) {
            throw ValidationException::withMessages([
                'payment_numbers' => 'Add a payout number (Wave, AfriMoney or QMoney) in My account first. The money given to your fund is paid out to it.',
            ]);
        }

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'category' => ['required', 'string', Rule::in(array_keys(Campaign::CATEGORIES))],
            'organizer_name' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:5000'],
            'goal_amount' => ['required', 'numeric', 'min:1', 'max:9999999999'],
            // PHP's default upload limit is 2 MB; the website shrinks photos before sending.
            'image' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ], [
            'category.required' => 'Please choose a category for your fund.',
            'category.in' => 'Please choose a category from the list.',
            'image.max' => 'The photo must be smaller than 2 MB.',
            'image.uploaded' => 'The photo could not be uploaded. Try a smaller picture.',
        ]);

        if ($request->hasFile('image')) {
            $data['image_path'] = FundImage::store($request->file('image'));
        }
        unset($data['image']);

        $campaign = new Campaign($data);
        $campaign->owner()->associate($request->user());
        $campaign->save(); // approved_at stays null = pending approval

        return response()->json($this->present($campaign->loadTotals(), $request->user()), 201);
    }

    /**
     * One fund, with its most recent confirmed donations and the owner's
     * numbers donors can pay. Pending or hidden funds are only visible to
     * their owner and to admins.
     */
    public function show(Request $request, Campaign $campaign, PaymentMethods $methods): JsonResponse
    {
        $viewer = auth('sanctum')->user();
        $canSeePrivate = $viewer && ! $viewer->isSuspended()
            && ($viewer->is_admin || $campaign->user_id === $viewer->id);

        abort_unless($campaign->isPublic() || $canSeePrivate, 404);

        $recent = $campaign->donations()
            ->confirmed()
            ->latest()
            ->limit(10)
            ->get(['id', 'donor_name', 'amount', 'created_at'])
            ->map(fn (Donation $d) => [
                'id' => $d->id,
                'donor_name' => $d->donor_name,
                'amount' => (float) $d->amount,
                'created_at' => $d->created_at,
            ]);

        return response()->json([
            ...$this->present($campaign->loadTotals(), $viewer),
            'recent_donations' => $recent,
            'payment_methods' => $this->donationMethods($campaign, $methods),
            // "Pay online with Modem Pay": test mode only, null when not set up.
            'online_payment' => app(ModemPay::class)->enabled() ? [
                'key' => ModemPay::METHOD,
                'label' => ModemPay::LABEL,
                'test_mode' => true,
                'min_amount' => app(ModemPay::class)->minAmount(),
            ] : null,
        ]);
    }

    /**
     * How to pay this fund: one entry per method the owner has a number for.
     * The donation goes to the owner's number; an optional tip goes to the
     * platform's own number (tip_number), when one is set.
     */
    private function donationMethods(Campaign $campaign, PaymentMethods $methods): array
    {
        $campaign->loadMissing('owner.paymentNumbers');
        $numbers = $campaign->donationNumbers($methods);

        return collect($methods->all())
            ->filter(fn (PaymentMethod $m) => isset($numbers[$m->key()]))
            ->map(fn (PaymentMethod $m) => [
                'key' => $m->key(),
                'label' => $m->label(),
                'number' => $numbers[$m->key()],
                'account_name' => $campaign->owner->name,
                // Networks a donor's own wallet can be on (e.g. AfriMoney: africell), for the sender number.
                'networks' => $m->networks(),
                ...$m->publicDetails(),
            ])
            ->values()
            ->all();
    }

    private function present(Campaign $campaign, ?User $viewer = null): array
    {
        return [
            'id' => $campaign->id,
            'title' => $campaign->title,
            'category' => $campaign->category,
            'organizer_name' => $campaign->organizer_name,
            'description' => $campaign->description,
            'goal_amount' => (float) $campaign->goal_amount,
            'raised_amount' => (float) ($campaign->raised_amount ?? 0),
            'donations_count' => (int) $campaign->donations_count,
            'image_url' => $campaign->imageUrl(),
            'card_image_url' => $campaign->cardImageUrl(),
            'status' => $campaign->status(),
            'is_owner' => $viewer !== null && $campaign->user_id === $viewer->id,
            'created_at' => $campaign->created_at,
        ];
    }
}
