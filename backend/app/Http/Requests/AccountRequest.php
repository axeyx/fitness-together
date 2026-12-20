<?php

namespace App\Http\Requests;

use App\Services\Moderation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class AccountRequest extends FormRequest
{
    public function rules(): array
    {
        return $this->isMethod('patch') ? ['display_name' => 'required|string|max:60'] : [
            'identity_token' => 'required|string|max:8192', 'authorization_code' => 'required|string|max:2048',
            'nonce' => 'required|string|size:64'];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if (array_diff_key($this->all(), $this->rules())) {
                $validator->errors()->add('request', 'Unexpected fields.');
            }
            Moderation::check($validator);
        }];
    }
}
