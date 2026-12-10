<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One site setting. Read through App\Support\SiteSettings, which caches and supplies defaults. */
class Setting extends Model
{
    protected $primaryKey = 'key';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = ['key', 'value'];
}
