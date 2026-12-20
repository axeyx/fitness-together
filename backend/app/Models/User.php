<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens;

    protected $fillable = ['apple_subject', 'display_name'];

    protected $hidden = ['apple_subject', 'apple_refresh_token'];

    public const NOTICE = '2026-12-20';

    public function acceptedTerms(): bool
    {
        return $this->terms_accepted_at && $this->consent_version === self::NOTICE;
    }

    public function canJournal(): bool
    {
        return $this->acceptedTerms() && $this->fitness_consented_at;
    }

    public function recordConsent(): void
    {
        $now = now()->format('Y-m-d H:i:s.u');
        if (! $this->acceptedTerms()) {
            $this->terms_accepted_at = $now;
        }
        $this->fitness_consented_at = $now;
        $this->consent_version = self::NOTICE;
        $this->consent_revision++;
        $this->save();
    }

    protected function casts(): array
    {
        return ['apple_refresh_token' => 'encrypted'];
    }
}
