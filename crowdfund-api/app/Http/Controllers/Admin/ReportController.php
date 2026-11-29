<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Report;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    /** status=open (default) or status=resolved (dismissed + fund hidden). */
    public function index(Request $request): JsonResponse
    {
        $status = $request->validate(['status' => ['nullable', 'in:open,resolved']])['status'] ?? 'open';

        $reports = Report::with(['fund:id,title,hidden_at', 'user:id,name,email'])
            ->when(
                $status === 'open',
                fn ($q) => $q->where('status', Report::OPEN),
                fn ($q) => $q->whereIn('status', [Report::DISMISSED, Report::FUND_HIDDEN])->latest('reviewed_at'),
            )
            ->latest()
            ->limit(200)
            ->get()
            ->map(fn (Report $r) => $this->present($r));

        return response()->json([
            'reports' => $reports,
            'open_count' => Report::where('status', Report::OPEN)->count(),
        ]);
    }

    /** Hide the reported fund; this closes every open report on that fund. */
    public function hideFund(Report $report): JsonResponse
    {
        abort_if($report->status !== Report::OPEN, 409, 'This report has already been handled.');

        DB::transaction(function () use ($report) {
            Campaign::whereKey($report->fund_id)->whereNull('hidden_at')->update(['hidden_at' => now()]);
            Report::where('fund_id', $report->fund_id)
                ->where('status', Report::OPEN)
                ->update(['status' => Report::FUND_HIDDEN, 'reviewed_at' => now()]);
        });

        return response()->json($this->present($report->fresh(['fund:id,title,hidden_at', 'user:id,name,email'])));
    }

    public function dismiss(Report $report): JsonResponse
    {
        $updated = Report::whereKey($report->id)
            ->where('status', Report::OPEN)
            ->update(['status' => Report::DISMISSED, 'reviewed_at' => now()]);

        abort_if($updated === 0, 409, 'This report has already been handled.');

        return response()->json($this->present($report->fresh(['fund:id,title,hidden_at', 'user:id,name,email'])));
    }

    /** Undo "Hide fund" (e.g. after a mistake). */
    public function unhideFund(Campaign $campaign): JsonResponse
    {
        $campaign->forceFill(['hidden_at' => null])->save();

        return response()->json(['id' => $campaign->id, 'hidden' => false]);
    }

    private function present(Report $r): array
    {
        return [
            'id' => $r->id,
            'fund' => [
                'id' => $r->fund->id,
                'title' => $r->fund->title,
                'hidden' => $r->fund->hidden_at !== null,
            ],
            'reason' => $r->reason,
            'reason_label' => Report::REASONS[$r->reason] ?? $r->reason,
            'note' => $r->note,
            'status' => $r->status,
            'reporter' => ['name' => $r->user->name, 'email' => $r->user->email],
            'created_at' => $r->created_at,
            'reviewed_at' => $r->reviewed_at,
        ];
    }
}
