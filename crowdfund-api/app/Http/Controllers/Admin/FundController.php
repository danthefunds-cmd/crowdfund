<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Payments\PaymentMethods;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Admin: every fund, with approve / hide / show. */
class FundController extends Controller
{
    public function __construct(private readonly PaymentMethods $methods) {}

    private const STATUSES = [
        Campaign::STATUS_PENDING,
        Campaign::STATUS_ACTIVE,
        Campaign::STATUS_COMPLETED,
        Campaign::STATUS_HIDDEN,
    ];

    /** ?status=pending|active|completed|hidden&search=title&page=N */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', Rule::in(self::STATUSES)],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $search = trim((string) ($data['search'] ?? ''));

        $funds = Campaign::query()
            ->with(['owner:id,name,email', 'owner.paymentNumbers'])
            ->withTotals()
            ->when($data['status'] ?? null, fn ($q, $status) => $q->withStatus($status))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', '%'.addcslashes($search, '%_\\').'%'))
            ->latest()
            ->paginate(25);

        $counts = collect(self::STATUSES)->mapWithKeys(fn ($s) => [$s => Campaign::withStatus($s)->count()]);

        return response()->json([
            'funds' => $funds->getCollection()->map(fn (Campaign $c) => $this->present($c)),
            'counts' => $counts,
            'meta' => [
                'page' => $funds->currentPage(),
                'last_page' => $funds->lastPage(),
                'total' => $funds->total(),
            ],
        ]);
    }

    public function approve(Campaign $campaign): JsonResponse
    {
        if (! $campaign->isApproved()) {
            $campaign->forceFill(['approved_at' => now()])->save();
        }

        return $this->fresh($campaign);
    }

    public function hide(Campaign $campaign): JsonResponse
    {
        if (! $campaign->isHidden()) {
            $campaign->forceFill(['hidden_at' => now()])->save();
        }

        return $this->fresh($campaign);
    }

    public function show(Campaign $campaign): JsonResponse
    {
        $campaign->forceFill(['hidden_at' => null])->save();

        return $this->fresh($campaign);
    }

    private function fresh(Campaign $campaign): JsonResponse
    {
        return response()->json($this->present(
            Campaign::with(['owner:id,name,email', 'owner.paymentNumbers'])->withTotals()->findOrFail($campaign->id)
        ));
    }

    private function present(Campaign $c): array
    {
        $raised = (float) ($c->raised_amount ?? 0);
        $goal = (float) $c->goal_amount;

        return [
            'id' => $c->id,
            'title' => $c->title,
            'category' => $c->category,
            'organizer_name' => $c->organizer_name,
            'owner' => $c->owner ? ['id' => $c->owner->id, 'name' => $c->owner->name, 'email' => $c->owner->email] : null,
            'goal_amount' => $goal,
            'raised_amount' => $raised,
            'progress' => $goal > 0 ? round(min(100, $raised / $goal * 100), 1) : 0,
            'donations_count' => (int) $c->donations_count,
            // Methods donors can use: the ones the owner has a number for. Empty = can't take donations.
            'payment_methods' => array_keys($c->donationNumbers($this->methods)),
            'status' => $c->status(),
            'approved' => $c->isApproved(),
            'hidden' => $c->isHidden(),
            'created_at' => $c->created_at,
        ];
    }
}
