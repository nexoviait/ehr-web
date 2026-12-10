<?php

namespace App\Console\Commands;

use App\Models\Vaccination;
use App\Support\Notify;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Notifications\DatabaseNotification;

/** Reminds patients once when a recorded vaccine's next dose is due within a week (or overdue). */
class NotifyVaccinesDue extends Command
{
    protected $signature = 'notifications:vaccines-due {--days=7 : Remind this many days ahead}';

    protected $description = 'Notify patients whose next vaccine dose is due soon (once per dose)';

    public function handle(): int
    {
        $today = CarbonImmutable::now(config('app.clinic_timezone'))->startOfDay();
        $sent = 0;

        Vaccination::query()
            ->whereNotNull('next_due_on')
            ->where('next_due_on', '<=', $today->addDays((int) $this->option('days'))->toDateString())
            ->where('next_due_on', '>=', $today->subDays(30)->toDateString())
            ->with('patient')
            ->chunkById(200, function ($vaccinations) use (&$sent): void {
                foreach ($vaccinations as $v) {
                    $already = DatabaseNotification::query()
                        ->where('notifiable_id', $v->patient_id)
                        ->where('data->kind', 'vaccine.due')
                        ->where('data->vaccination_id', $v->getKey())
                        ->exists();
                    if (! $already && $v->patient) {
                        Notify::vaccineDue($v);
                        $sent++;
                    }
                }
            });

        $this->info("Sent {$sent} reminder(s).");

        return self::SUCCESS;
    }
}
