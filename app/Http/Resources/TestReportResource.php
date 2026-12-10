<?php

namespace App\Http\Resources;

use App\Models\TestReport;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin TestReport */
class TestReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'report_no' => $this->report_no,
            'patient_id' => $this->patient_id,
            'patient' => new PersonResource($this->whenLoaded('patient')),
            'test_name' => $this->test_name,
            'specimen' => $this->specimen,
            'reported_on' => $this->reported_on->format('Y-m-d'),
            'body_part' => $this->body_part?->value,
            'result_text' => $this->result_text,
            'notes' => $this->notes,
            'has_file' => $this->hasFile(),
            'file_name' => $this->file_name,
            'mime_type' => $this->mime_type,
            'file_size' => $this->file_size,
            'uploaded_by' => new PersonResource($this->whenLoaded('uploader')),
            'referred_by' => $this->referred_by ? new PersonResource($this->whenLoaded('referrer')) : null,
            'results' => $this->whenLoaded('results', fn () => $this->results->map(fn ($r) => [
                'id' => $r->id,
                'parameter' => $r->parameter,
                'value' => $r->value,
                'unit' => $r->unit,
                'reference_range' => $r->reference_range,
                'flag' => $r->flag,
            ])->values(), []),
            'expires_at' => $this->expires_at->toIso8601String(),
            'is_expired' => $this->isExpired(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
