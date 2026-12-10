<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lab reports: a printable report number, the specimen, the referring doctor, and the
 * results as rows (parameter, value, unit, reference range, flag) instead of free text.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('test_reports', function (Blueprint $table) {
            $table->string('report_no', 20)->nullable()->after('id');
            $table->string('specimen', 100)->nullable()->after('test_name');
            $table->foreignUuid('referred_by')->nullable()->after('uploaded_by')->constrained('users')->nullOnDelete();
        });

        // Existing reports get a number too, so every report prints the same way.
        $used = [];
        DB::table('test_reports')->whereNull('report_no')->orderBy('id')->each(function ($row) use (&$used): void {
            do {
                $no = 'TR-'.date('ymd', strtotime((string) $row->created_at)).'-'.strtoupper(substr(bin2hex(random_bytes(4)), 0, 5));
            } while (isset($used[$no]));
            $used[$no] = true;
            DB::table('test_reports')->where('id', $row->id)->update(['report_no' => $no]);
        });

        Schema::table('test_reports', function (Blueprint $table) {
            $table->unique('report_no');
        });

        Schema::create('test_report_results', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('test_report_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('position')->default(0);
            $table->string('parameter', 150);
            $table->string('value', 100);
            $table->string('unit', 50)->nullable();
            $table->string('reference_range', 100)->nullable();
            // Worked out from value and range when both are numeric: low, normal or high.
            $table->string('flag', 10)->nullable();
            $table->timestamps();

            $table->index(['test_report_id', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('test_report_results');
        Schema::table('test_reports', function (Blueprint $table) {
            $table->dropUnique(['report_no']);
            $table->dropConstrainedForeignId('referred_by');
            $table->dropColumn(['report_no', 'specimen']);
        });
    }
};
