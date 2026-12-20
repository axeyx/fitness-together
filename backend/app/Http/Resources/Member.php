<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class Member extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Historical consumers must use the exact membership period, even after rejoining.
        if ($this->left_at !== null) {
            return ['name' => $this->departure_alias, 'emblem' => 'skull', 'label' => 'Former member'];
        }

        return ['period' => $this->period, 'name' => $this->display_name, 'role' => $this->owner_since ? 'owner' : 'member', 'self' => $this->user_id === $request->user()->id];
    }
}
