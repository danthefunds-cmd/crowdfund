<?php

namespace App\Http\Controllers\Admin;

use App\Enums\DonationStatus;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use App\Payments\PaymentMethods;
use App\Support\DonationView;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin: registered users. Responses list fields explicitly, so passwords,
 * remember tokens and API tokens are never included.
 */
class UserController extends Controller
{
    public function __construct(private readonly PaymentMethods $methods) {}

    /** ?search=name-or-email&page=N */
    public function index(Request $request): JsonResponse
    {
        $request->validate(['search' => ['nullable', 'string', 'max:100']]);
        $search = trim((string) $request->input('search'));

        $users = $this->withStats(User::query())
            ->when($search !== '', function (Builder $q) use ($search) {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like));
            })
            ->latest()
            ->paginate(25);

        return response()->json([
            'users' => $users->getCollection()->map(fn (User $u) => $this->summary($u)),
            'meta' => $this->meta($users),
        ]);
    }

    /** One user: account details, their funds, donations they gave and received. */
    public function show(User $user): JsonResponse
    {
        $user = $this->withStats(User::whereKey($user->id))->firstOrFail();

        $funds = $user->funds()->withTotals()->latest()->get()->map(fn (Campaign $c) => [
            'id' => $c->id,
            'title' => $c->title,
            'goal_amount' => (float) $c->goal_amount,
            'raised_amount' => (float) ($c->raised_amount ?? 0),
            'donations_count' => (int) $c->donations_count,
            'status' => $c->status(),
            'created_at' => $c->created_at,
        ]);

        $given = $user->donations()->with('campaign:id,title')->latest()->limit(100)->get()
            ->map(fn (Donation $d) => $this->donationRow($d));

        $received = Donation::with('campaign:id,title')
            ->whereIn('campaign_id', $user->funds()->select('id'))
            ->latest()->limit(100)->get()
            ->map(fn (Donation $d) => $this->donationRow($d));

        return response()->json([
            'user' => $this->summary($user),
            'funds' => $funds,
            'donations_given' => $given,
            'donations_received' => $received,
        ]);
    }

    public function suspend(Request $request, User $user): JsonResponse
    {
        abort_if($user->is($request->user()), 422, "You can't suspend your own account.");
        abort_if($user->is_admin, 422, "Admins can't be suspended here. Remove their admin role first.");

        if (! $user->isSuspended()) {
            $user->forceFill(['suspended_at' => now()])->save();
        }
        // Log them out everywhere.
        $user->tokens()->delete();

        return $this->fresh($user);
    }

    public function unsuspend(User $user): JsonResponse
    {
        $user->forceFill(['suspended_at' => null])->save();

        return $this->fresh($user);
    }

    private function fresh(User $user): JsonResponse
    {
        return response()->json($this->summary($this->withStats(User::whereKey($user->id))->firstOrFail()));
    }

    /** Adds funds_count, received_total, donated_total and saved payout numbers. */
    private function withStats(Builder $query): Builder
    {
        $confirmed = DonationStatus::Confirmed->value;

        return $query
            ->with('paymentNumbers:id,user_id,method,number')
            ->withCount('funds')
            ->withSum(['donations as donated_total' => fn ($q) => $q->where('status', $confirmed)], 'amount')
            ->addSelect(['received_total' => Donation::query()
                ->selectRaw('coalesce(sum(donations.amount), 0)')
                ->join('campaigns', 'campaigns.id', '=', 'donations.campaign_id')
                ->whereColumn('campaigns.user_id', 'users.id')
                ->where('donations.status', $confirmed),
            ]);
    }

    private function summary(User $u): array
    {
        $numbers = $u->paymentNumbers->pluck('number', 'method');

        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone,
            'is_admin' => (bool) $u->is_admin,
            'suspended' => $u->isSuspended(),
            'suspended_at' => $u->suspended_at,
            'joined_at' => $u->created_at,
            'funds_count' => (int) $u->funds_count,
            'received_total' => (float) ($u->received_total ?? 0),
            'donated_total' => (float) ($u->donated_total ?? 0),
            'payout_accounts' => collect($this->methods->all())->map(fn ($m, $key) => [
                'method' => $key,
                'label' => $m->label(),
                'number' => $numbers[$key] ?? null,
                // Not shown to donors (old format or wrong network) and why.
                'needs_update' => $this->methods->numberProblem($key, $numbers[$key] ?? null) !== null,
                'issue' => $this->methods->numberProblem($key, $numbers[$key] ?? null),
            ])->values(),
        ];
    }

    private function donationRow(Donation $d): array
    {
        return [
            'id' => $d->id,
            'fund' => $d->campaign ? ['id' => $d->campaign->id, 'title' => $d->campaign->title] : null,
            'donor_name' => $d->donor_name,
            'amount' => (float) $d->amount,
            'method' => $d->payment_method,
            'method_label' => DonationView::methodLabel($d->payment_method),
            'transaction_id' => $d->transaction_id,
            'status' => $d->status,
            'created_at' => $d->created_at,
        ];
    }

    private function meta($paginator): array
    {
        return [
            'page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'total' => $paginator->total(),
            'per_page' => $paginator->perPage(),
        ];
    }
}
