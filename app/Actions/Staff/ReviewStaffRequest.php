<?php

namespace App\Actions\Staff;

use App\Enums\StaffRequestStatus;
use App\Models\StaffRequest;
use App\Models\User;
use App\Support\Notify;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class ReviewStaffRequest
{
    /** Approving grants the requested staff role; each request can be reviewed once. */
    public function handle(User $admin, StaffRequest $request, bool $approve): StaffRequest
    {
        $reviewed = DB::transaction(function () use ($admin, $request, $approve): StaffRequest {
            $locked = StaffRequest::query()->lockForUpdate()->findOrFail($request->getKey());

            if ($locked->status !== StaffRequestStatus::Pending) {
                throw new ConflictHttpException('This request has already been reviewed.');
            }

            $locked->update([
                'status' => $approve ? StaffRequestStatus::Approved : StaffRequestStatus::Rejected,
                'reviewed_by' => $admin->getKey(),
                'reviewed_at' => now(),
            ]);

            if ($approve) {
                $locked->user->assignRole($locked->role);
            }

            return $locked->load(['user', 'reviewer:id,name']);
        });
        Notify::staffReviewed($reviewed);

        return $reviewed;
    }
}
