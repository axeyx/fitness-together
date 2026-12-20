<?php

namespace App\Http\Controllers;

use App\Http\Requests\AccountRequest;
use App\Http\Resources\Account;
use App\Models\User;
use App\Services\AppleIdentity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SessionController
{
    public function challenge()
    {
        $nonce = bin2hex(random_bytes(32));
        DB::table('apple_challenges')->where('expires_at', '<=', now())->delete();
        DB::table('apple_challenges')->insert(['digest' => hash('sha256', $nonce), 'expires_at' => now()->addMinutes(5)]);

        return response()->json(['nonce' => $nonce])->header('Cache-Control', 'no-store');
    }

    public function login(AccountRequest $request, AppleIdentity $apple)
    {
        $data = $request->validated();
        $used = DB::table('apple_challenges')->where('digest', hash('sha256', $data['nonce']))->where('expires_at', '>', now())->delete();
        abort_unless($used === 1, 401);
        [$sub,$refresh] = $apple->verify($data['identity_token'], $data['nonce'], $data['authorization_code']);

        return DB::transaction(function () use ($sub, $refresh) {
            $user = User::firstOrCreate(['apple_subject' => $sub]);
            $user = User::lockForUpdate()->findOrFail($user->id);
            $user->apple_refresh_token = $refresh;
            $user->save();
            $token = $user->createToken('ios', ['*'], now()->addDays(30));

            return response()->json(['data' => new Account($user), 'token' => $token->plainTextToken])->header('Cache-Control', 'no-store');
        });
    }

    public function show(Request $request)
    {
        return new Account($request->user());
    }

    public function update(AccountRequest $request)
    {
        $request->user()->update($request->validated());
        DB::table('groups')->where('id', $request->user()->current_group_id)->increment('journal_revision');

        return new Account($request->user());
    }

    public function logoutAll(Request $request)
    {
        DB::transaction(function () use ($request) {
            $user = User::lockForUpdate()->findOrFail($request->user()->id);
            if ($user->tokens()->whereKey($request->user()->currentAccessToken()->id)->exists()) {
                $user->tokens()->delete();
                logger()->info('apple.sessions.signed_out');
            }
        });

        return response()->noContent();
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
