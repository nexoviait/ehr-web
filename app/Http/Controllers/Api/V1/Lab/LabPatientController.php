<?php

namespace App\Http\Controllers\Api\V1\Lab;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Patient lookup for the lab desk. Identity only (name, contact, age, sex): enough to match the
 * person at the counter, nothing from their medical record. A search term is required so the
 * lab cannot page through the whole patient list.
 */
#[Group('Laboratory', weight: 7)]
class LabPatientController extends Controller
{
    private const LIMIT = 20;

    /** Find a patient for a new report by name, email or phone (no medical data). */
    public function __invoke(Request $request): JsonResponse
    {
        $search = trim((string) $request->validate([
            'search' => ['required', 'string', 'min:2', 'max:100'],
        ], [
            'search.required' => 'Type at least 2 letters of the name, phone or email.',
            'search.min' => 'Type at least 2 letters of the name, phone or email.',
        ])['search']);

        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $search).'%';

        $patients = User::query()
            ->withRole(Role::Patient)
            ->where(fn (Builder $q) => $q->where('users.name', 'like', $like)
                ->orWhere('users.email', 'like', $like)
                ->orWhereHas('profile', fn (Builder $p) => $p->where('phone', 'like', $like)))
            ->with('profile:user_id,phone,date_of_birth,gender')
            ->orderBy('users.name')
            ->limit(self::LIMIT)
            ->get();

        return response()->json(['data' => $patients->map(fn (User $p) => [
            'id' => $p->id,
            'name' => $p->name,
            'email' => $p->email,
            'phone' => $p->profile?->phone,
            'gender' => $p->profile?->gender,
            'age' => $p->profile?->date_of_birth?->age,
        ])]);
    }
}
