<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ActivityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $own = $this->user_id === $request->user()->id;
        $personal = ! $request->isMethod('get') || $request->input('scope') === 'mine' || $this->group_id !== $request->user()->current_group_id;
        $former = $this->left_at !== null && ! $personal;
        $own = $own && ! $former;
        $detail = $request->route('activity') !== null || ! $request->isMethod('get');
        $data = ['id' => $this->id, 'sport' => $this->sport, 'started_at' => $this->started_at->toISOString(),
            'completed_at' => $this->started_at->addSeconds($this->seconds)->format('Y-m-d\TH:i:s\Z'),
            'seconds' => $this->seconds, 'own' => $own, 'former' => $former,
            'author' => $former ? $this->departure_alias : ($own ? 'You' : $this->display_name),
            'metrics' => $this->metrics];
        if ($detail) {
            if ($own) {
                $data['effort'] = $this->effort;
                $data['revision'] = $this->revision;
            }
            if ($this->sport === 'gym') {
                $data['exercises'] = $this->workout();
            }
        }

        return $data;
    }
}
