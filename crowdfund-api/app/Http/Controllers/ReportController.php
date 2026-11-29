<?php

namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Report;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    /** A logged-in user reports a fund. */
    public function store(Request $request, Campaign $campaign): JsonResponse
    {
        abort_unless($campaign->isPublic(), 404);

        $data = $request->validate([
            'reason' => ['required', Rule::in(array_keys(Report::REASONS))],
            'note' => ['nullable', 'string', 'max:1000', 'required_if:reason,other'],
        ], [
            'reason.in' => 'Please choose a reason.',
            'note.required_if' => 'Please tell us a little more when choosing "Other".',
        ]);

        $alreadyOpen = $campaign->reports()
            ->where('user_id', $request->user()->id)
            ->where('status', Report::OPEN)
            ->exists();

        abort_if($alreadyOpen, 422, 'You have already reported this fund. Our team will review it.');

        $report = new Report([
            'reason' => $data['reason'],
            'note' => isset($data['note']) ? trim($data['note']) : null,
        ]);
        $report->fund()->associate($campaign);
        $report->user()->associate($request->user());
        $report->save();

        return response()->json(['id' => $report->id, 'status' => $report->status], 201);
    }
}
