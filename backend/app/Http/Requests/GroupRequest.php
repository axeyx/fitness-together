<?php

namespace App\Http\Requests;

use App\Models\Group;
use App\Services\Moderation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class GroupRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->routeIs('group.join') && is_string($this->input('code'))) {
            $this->merge(['code' => strtoupper(str_replace(['-', ' '], '', $this->input('code')))]);
        }
    }

    public function rules(): array
    {
        $identity = ['name' => ['required', 'string', 'max:60', 'not_regex:/[[:cntrl:]]/'], 'emblem' => ['required', 'string', Rule::in(array_keys(Group::EMBLEMS))]];

        return match ($this->route()->getName()) {
            'group.create' => $identity + ['timezone' => 'required|string|max:64|timezone'],
            'group.update' => $identity,
            'group.join' => ['code' => ['required', 'string', 'regex:/^[0-9A-F]{20}$/D']],
            'group.members' => ['page' => 'sometimes|integer|min:1|max:10000'],
            default => [],
        };
    }

    public function after(): array
    {
        return [function (Validator $v) {
            if (array_diff_key($this->all(), $this->rules())) {
                $v->errors()->add('request', 'Unexpected fields.');
            }
            Moderation::check($v);
        }];
    }
}
