<?php

namespace App\Http\Resources;

use App\Models\Group;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

class Account extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'display_name' => $this->display_name, 'consent' => [
            'terms' => $this->resource->acceptedTerms(),
            'withdrawn' => (bool) ($this->fitness_withdrawn_at && ! $this->fitness_consented_at),
            'fitness' => $this->resource->canJournal(),
            'revision' => (int) $this->consent_revision,
        ], 'group' => $this->resource->canJournal() ? $this->groupSummary() : null];
    }

    private function groupSummary(): ?array
    {
        if (! $this->current_group_id) {
            return null;
        }
        $group = Group::whereKey($this->current_group_id)->whereNull('archived_at')->first(['id', 'owner_id', 'name', 'emblem', 'timezone', 'journal_revision']);
        $membership = $group?->members()->where('user_id', $this->id)->first();
        if (! $membership) {
            return null;
        }
        $owner = $group->owner_id === $this->id;
        $invite = $owner ? $group->invitations()->first() : null;

        return [
            'revision' => $group->journal_revision.'.'.now($group->timezone)->toDateString().'.'.$membership->journey_seen.'.'.$membership->collection_seen,
            'membership_id' => $membership->id, 'joined_at' => Carbon::parse($membership->joined_at)->toISOString(), 'name' => $group->name, 'timezone' => $group->timezone, 'emblem' => $group->emblem,
            'owner' => $owner, 'count' => $group->members()->count(),
            'invitation' => $invite ? ['id' => $invite->id, 'expires_at' => Carbon::parse($invite->expires_at)->toISOString()] : null,
        ];
    }
}
