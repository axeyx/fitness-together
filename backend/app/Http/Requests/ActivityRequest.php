<?php

namespace App\Http\Requests;

use App\Journal\Sports;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ActivityRequest extends FormRequest
{
    public function rules(): array
    {
        $rules = ['retry_key' => 'required|uuid', 'sport' => ['required', 'string', Rule::in(Sports::TYPES)],
            'completed_at' => 'required|string|date_format:Y-m-d\TH:i:s\Z', 'seconds' => 'required|integer:strict|between:1,604800'];
        if ($this->isMethod('patch')) {
            $rules['revision'] = 'required|integer:strict|min:1';
        }

        return $rules + Sports::rules($this->input('sport'));
    }

    public function after(): array
    {
        return [function (Validator $v) {
            if (array_diff_key($this->all(), $this->rules())) {
                $v->errors()->add('request', 'Unexpected activity fields.');
            }
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $data = $this->all();
            foreach ($data['exercises'] ?? [] as $exercise) {
                $mode = $exercise['mode'];
                foreach ($exercise['sets'] as $set) {
                    $required = match ($mode) {
                        'timed' => ['seconds'],'bodyweight' => ['reps'],default => ['reps', 'kg']
                    };
                    if (array_diff($required, array_keys($set)) || ($mode === 'timed' && count($set) !== 1) || ($mode !== 'timed' && isset($set['seconds'])) || (in_array($mode, ['weighted', 'assisted']) && ($set['kg'] ?? 0) <= 0)) {
                        $v->errors()->add('exercises', 'Check repetitions, load and time for each set mode.');

                        return;
                    }
                }
            }
        }];
    }
}
