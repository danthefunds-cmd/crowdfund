<?php

namespace App\Http\Controllers;

use App\Payments\PaymentMethod;
use App\Payments\PaymentMethods;
use Illuminate\Http\JsonResponse;

class PaymentMethodController extends Controller
{
    public function index(PaymentMethods $methods): JsonResponse
    {
        return response()->json([
            'currency' => config('payments.currency'),
            'methods' => array_values(array_map(fn (PaymentMethod $m) => [
                'key' => $m->key(),
                'label' => $m->label(),
                ...$m->publicDetails(),
            ], $methods->all())),
        ]);
    }
}
