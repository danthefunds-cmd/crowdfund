<?php

namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use App\Support\FundImage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'organizer_name' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:5000'],
            'goal_amount' => ['required', 'numeric', 'min:1', 'max:9999999999'],
            // PHP's default upload limit is 2 MB; the website shrinks photos before sending.
            'image' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ], [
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
     * One fund, with its most recent confirmed donations. Pending or hidden
     * funds are only visible to their owner and to admins.
     */
    public function show(Request $request, Campaign $campaign): JsonResponse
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
        ]);
    }

    private function present(Campaign $campaign, ?User $viewer = null): array
    {
        return [
            'id' => $campaign->id,
            'title' => $campaign->title,
            'organizer_name' => $campaign->organizer_name,
            'description' => $campaign->description,
            'goal_amount' => (float) $campaign->goal_amount,
            'raised_amount' => (float) ($campaign->raised_amount ?? 0),
            'donations_count' => (int) $campaign->donations_count,
            'image_url' => $campaign->imageUrl(),
            'status' => $campaign->status(),
            'is_owner' => $viewer !== null && $campaign->user_id === $viewer->id,
            'created_at' => $campaign->created_at,
        ];
    }
}
