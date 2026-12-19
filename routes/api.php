<?php

use App\Http\Controllers\Api\V1\AccountController;
use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\CareAssignmentController;
use App\Http\Controllers\Api\V1\Admin\DoctorController as AdminDoctorController;
use App\Http\Controllers\Api\V1\Admin\SettingsController;
use App\Http\Controllers\Api\V1\Admin\StatsController;
use App\Http\Controllers\Api\V1\Admin\UserController;
use App\Http\Controllers\Api\V1\AppointmentController;
use App\Http\Controllers\Api\V1\AppointmentStatusController;
use App\Http\Controllers\Api\V1\Auth\PasswordController;
use App\Http\Controllers\Api\V1\Auth\PasswordResetController;
use App\Http\Controllers\Api\V1\Auth\RegisterController;
use App\Http\Controllers\Api\V1\Auth\SessionController;
use App\Http\Controllers\Api\V1\Auth\TokenController;
use App\Http\Controllers\Api\V1\BodyPartController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\DirectoryController;
use App\Http\Controllers\Api\V1\DispensePrescriptionController;
use App\Http\Controllers\Api\V1\Doctor\OverviewController as DoctorOverviewController;
use App\Http\Controllers\Api\V1\DoctorAvailabilityController;
use App\Http\Controllers\Api\V1\DoctorProfileController;
use App\Http\Controllers\Api\V1\DoctorScheduleController;
use App\Http\Controllers\Api\V1\DoctorTimeOffController;
use App\Http\Controllers\Api\V1\DrugProductController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\Lab\LabOverviewController;
use App\Http\Controllers\Api\V1\Lab\LabPatientController;
use App\Http\Controllers\Api\V1\Lab\LabReportController;
use App\Http\Controllers\Api\V1\Lab\LabTemplateController;
use App\Http\Controllers\Api\V1\MeController;
use App\Http\Controllers\Api\V1\MedicalRecordController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\PatientController;
use App\Http\Controllers\Api\V1\Pharmacy\MedicineController;
use App\Http\Controllers\Api\V1\Pharmacy\PurchaseController;
use App\Http\Controllers\Api\V1\Pharmacy\ReportController as PharmacyReportController;
use App\Http\Controllers\Api\V1\Pharmacy\SaleController;
use App\Http\Controllers\Api\V1\Pharmacy\StockController;
use App\Http\Controllers\Api\V1\Pharmacy\SupplierController;
use App\Http\Controllers\Api\V1\PrescriptionController;
use App\Http\Controllers\Api\V1\PrescriptionLookupController;
use App\Http\Controllers\Api\V1\PrescriptionRenewalController;
use App\Http\Controllers\Api\V1\ProfileAvatarController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\SiteController;
use App\Http\Controllers\Api\V1\StaffRequestController;
use App\Http\Controllers\Api\V1\StaffRequestReviewController;
use App\Http\Controllers\Api\V1\TestReportController;
use App\Http\Controllers\Api\V1\TestReportFileController;
use App\Http\Controllers\Api\V1\TestReportPdfController;
use App\Http\Controllers\Api\V1\UserAvatarController;
use App\Http\Controllers\Api\V1\VaccinationController;
use App\Support\SiteSettings;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API v1
|--------------------------------------------------------------------------
| Shared by the web SPA (Sanctum session cookies) and mobile clients
| (Sanctum bearer tokens). Every route is versioned under /api/v1.
*/

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::get('health', HealthController::class)->name('health');

    // Public branding and page text (the sign-in page shows them before anyone signs in).
    Route::get('site', [SiteController::class, 'show'])->name('site.show');
    Route::get('site/app-logo', [SiteController::class, 'appLogo'])->name('site.app-logo');
    Route::get('site/{kind}', [SiteController::class, 'asset'])->whereIn('kind', ['logo', 'favicon'])->name('site.asset');

    // ------------------------------------------------------------ Guests
    Route::prefix('auth')->name('auth.')->middleware('throttle:auth')->group(function (): void {
        Route::post('register', RegisterController::class)->name('register');
        Route::post('login', [SessionController::class, 'store'])->name('login');
        Route::post('token', TokenController::class)->name('token');
        Route::post('forgot-password', [PasswordResetController::class, 'sendLink'])->name('password.email');
        Route::post('reset-password', [PasswordResetController::class, 'reset'])->name('password.update');
    });

    // ------------------------------------------------------------ Authenticated
    Route::middleware(['auth:sanctum', 'active', 'throttle:api'])->group(function (): void {
        Route::post('auth/logout', [SessionController::class, 'destroy'])->name('auth.logout');
        Route::put('auth/password', PasswordController::class)->middleware('throttle:6,1')->name('auth.password');
        Route::get('me', MeController::class)->name('me');
        Route::delete('account', [AccountController::class, 'destroy'])->middleware('throttle:6,1')->name('account.destroy');
        Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
        Route::post('notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.read-all');
        Route::post('notifications/{id}/read', [NotificationController::class, 'read'])->whereUuid('id')->name('notifications.read');

        // Profile & directory
        Route::get('profile', [ProfileController::class, 'show'])->name('profile.show');
        Route::put('profile', [ProfileController::class, 'update'])->name('profile.update');
        Route::post('profile/avatar', [ProfileAvatarController::class, 'store'])->name('profile.avatar.store');
        Route::delete('profile/avatar', [ProfileAvatarController::class, 'destroy'])->name('profile.avatar.destroy');
        Route::get('users/{user}/avatar', UserAvatarController::class)->name('users.avatar');
        Route::get('body-parts', BodyPartController::class)->name('body-parts');
        Route::get('departments', DepartmentController::class)->name('departments');
        Route::put('profile/doctor', [DoctorProfileController::class, 'update'])->name('profile.doctor.update');
        Route::get('directory/doctors', [DirectoryController::class, 'doctors'])->name('directory.doctors');
        Route::get('directory/doctors/{doctor}/availability', [DoctorAvailabilityController::class, 'day'])->name('directory.availability');
        Route::get('directory/doctors/{doctor}/schedule', [DoctorAvailabilityController::class, 'summary'])->name('directory.schedule');

        // Doctor management (the doctor themself or an administrator)
        Route::prefix('doctors/{doctor}')->name('doctors.')->group(function (): void {
            Route::put('profile', [DoctorProfileController::class, 'updateFor'])->name('profile.update');
            Route::get('schedule', [DoctorScheduleController::class, 'show'])->name('schedule.show');
            Route::put('schedule', [DoctorScheduleController::class, 'update'])->name('schedule.update');
            Route::get('time-off', [DoctorTimeOffController::class, 'index'])->name('time-off.index');
            Route::post('time-off', [DoctorTimeOffController::class, 'store'])->name('time-off.store');
            Route::delete('time-off/{timeOff}', [DoctorTimeOffController::class, 'destroy'])->name('time-off.destroy');
        });

        // Doctor dashboard: today's clinic, decisions waiting, open visits, fresh lab results.
        Route::get('doctor/overview', DoctorOverviewController::class)->middleware('can:doctor-desk')->name('doctor.overview');

        // Appointments
        Route::apiResource('appointments', AppointmentController::class)->only(['index', 'store', 'show']);
        Route::patch('appointments/{appointment}/status', AppointmentStatusController::class)->name('appointments.status');

        // Patients & clinical data
        Route::apiResource('patients', PatientController::class)->only(['index', 'show']);
        Route::apiResource('patients.records', MedicalRecordController::class)->only(['index', 'store']);
        Route::apiResource('patients.vaccinations', VaccinationController::class)->only(['index', 'store', 'destroy']);
        Route::apiResource('patients.test-reports', TestReportController::class)->only(['index', 'store']);
        Route::get('test-reports/{testReport}/file', TestReportFileController::class)->name('test-reports.file');
        Route::get('test-reports/{testReport}/pdf', TestReportPdfController::class)->name('test-reports.pdf');

        // Lab desk: find the patient, start from a template, enter results.
        Route::prefix('lab')->name('lab.')->middleware('can:lab-desk')->group(function (): void {
            Route::get('overview', LabOverviewController::class)->name('overview');
            Route::get('patients', LabPatientController::class)->name('patients');
            Route::get('test-reports', LabReportController::class)->name('test-reports');
            Route::get('test-templates', LabTemplateController::class)->name('test-templates');
        });
        Route::apiResource('prescriptions', PrescriptionController::class)->only(['index', 'store']);

        // Renewal requests: the patient asks, the issuing doctor approves (new prescription) or declines.
        Route::post('prescriptions/{prescription}/renewals', [PrescriptionRenewalController::class, 'store'])->name('prescriptions.renewals.store');
        Route::get('prescription-renewals', [PrescriptionRenewalController::class, 'index'])->name('prescription-renewals.index');
        Route::post('prescription-renewals/{renewal}/approve', [PrescriptionRenewalController::class, 'approve'])->name('prescription-renewals.approve');
        Route::post('prescription-renewals/{renewal}/decline', [PrescriptionRenewalController::class, 'decline'])->name('prescription-renewals.decline');

        // Pharmacy
        Route::middleware('throttle:prescription-code')->group(function (): void {
            Route::get('prescriptions/lookup', PrescriptionLookupController::class)->name('prescriptions.lookup');
            Route::post('prescriptions/dispense', DispensePrescriptionController::class)->name('prescriptions.dispense');
        });
        // Bangladesh drug database (reference list) for prescribing and the pharmacy catalogue.
        Route::get('drug-products', DrugProductController::class)->middleware('can:clinical-staff')->name('drug-products');

        // Pharmacy management: catalogue, stock, suppliers, purchases, sales, reports.
        Route::prefix('pharmacy')->name('pharmacy.')->middleware('can:pharmacy-desk')->group(function (): void {
            Route::apiResource('medicines', MedicineController::class)->only(['index', 'store', 'show', 'update']);
            Route::apiResource('suppliers', SupplierController::class)->only(['index', 'store', 'update']);
            Route::apiResource('purchases', PurchaseController::class)->only(['index', 'store', 'show']);
            Route::get('stock-movements', [StockController::class, 'movements'])->name('stock-movements');
            Route::post('stock-adjustments', [StockController::class, 'adjust'])->name('stock-adjustments');
            Route::apiResource('sales', SaleController::class)->only(['index', 'store', 'show']);
            Route::get('sales/{sale}/receipt', [SaleController::class, 'receipt'])->name('sales.receipt');
            Route::post('sales/{sale}/returns', [SaleController::class, 'storeReturn'])->name('sales.returns');
            Route::get('overview', [PharmacyReportController::class, 'overview'])->name('overview');
            Route::get('reports/sales', [PharmacyReportController::class, 'sales'])->name('reports.sales');
            Route::get('reports/stock', [PharmacyReportController::class, 'stock'])->name('reports.stock');
        });

        // Staff applications
        Route::apiResource('staff-requests', StaffRequestController::class)->only(['index', 'store'])
            ->parameters(['staff-requests' => 'staffRequest']);
        Route::post('staff-requests/{staffRequest}/review', StaffRequestReviewController::class)->name('staff-requests.review');

        // Administration
        Route::prefix('admin')->name('admin.')->middleware('can:admin')->group(function (): void {
            Route::get('stats', StatsController::class)->name('stats');
            Route::get('users', [UserController::class, 'index'])->name('users.index');
            Route::post('users', [UserController::class, 'store'])->name('users.store');
            Route::patch('users/{user}', [UserController::class, 'update'])->name('users.update');
            Route::put('users/{user}/roles', [UserController::class, 'roles'])->name('users.roles');
            Route::post('users/{user}/deactivate', [UserController::class, 'deactivate'])->name('users.deactivate');
            Route::post('users/{user}/activate', [UserController::class, 'activate'])->name('users.activate');
            Route::post('users/{user}/password-reset', [UserController::class, 'passwordReset'])->middleware('throttle:6,1')->name('users.password-reset');
            Route::get('doctors', [AdminDoctorController::class, 'index'])->name('doctors.index');
            Route::post('care-assignments', [CareAssignmentController::class, 'store'])->name('care-assignments.store');
            Route::get('audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
            Route::get('settings', [SettingsController::class, 'show'])->name('settings.show');
            Route::put('settings', [SettingsController::class, 'update'])->name('settings.update');
            Route::post('settings/{kind}', [SettingsController::class, 'upload'])->whereIn('kind', SiteSettings::ASSETS)->name('settings.upload');
            Route::delete('settings/{kind}', [SettingsController::class, 'destroy'])->whereIn('kind', SiteSettings::ASSETS)->name('settings.destroy');
        });
    });
});
