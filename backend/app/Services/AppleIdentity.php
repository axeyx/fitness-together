<?php

namespace App\Services;

use App\Models\User;
use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

final class AppleIdentity
{
    private const ISSUER = 'https://appleid.apple.com';

    /** @return array{string,string} Verified subject and revocation material. */
    public function verify(#[\SensitiveParameter] string $identity, string $nonce, #[\SensitiveParameter] string $code): array
    {
        $client = config('apple.client');
        $path = config('apple.key_path');
        abort_unless($client && config('apple.team') && config('apple.key_id') && $path && is_readable($path), 503);
        try {
            $keys = Cache::remember('apple.public-keys', 3600, function () {
                $response = Http::timeout(8)->withoutRedirecting()->get(self::ISSUER.'/auth/keys');
                abort_unless($response->ok() && $response->json('keys'), 503);

                return $response->json();
            });
            $subject = $this->subject($identity, $keys, $client, $nonce);
            $secret = $this->secret($client);
            $response = Http::asForm()->timeout(10)->withoutRedirecting()->post(self::ISSUER.'/auth/token', [
                'client_id' => $client, 'client_secret' => $secret, 'grant_type' => 'authorization_code', 'code' => $code]);
            abort_if($response->json('error') === 'invalid_grant', 401);
            abort_unless($response->ok() && is_string($response->json('id_token')) && is_string($response->json('refresh_token')) && $response->json('refresh_token') !== '', 503);
            abort_unless($this->subject($response->json('id_token'), $keys, $client, null) === $subject, 401);

            return [$subject, $response->json('refresh_token')];
        } catch (ConnectionException) {
            abort(503);
        }
    }

    // Only Apple's explicit rejection is evidence of an invalid grant.
    public function checkSession(User $snapshot): string
    {
        $client = config('apple.client');
        try {
            $response = Http::asForm()->timeout(8)->withoutRedirecting()->post(self::ISSUER.'/auth/token', [
                'client_id' => $client, 'client_secret' => $this->secret($client),
                'grant_type' => 'refresh_token', 'refresh_token' => $snapshot->apple_refresh_token,
            ]);
        } catch (ConnectionException) {
            return 'unavailable';
        }
        if ($response->ok() && is_string($response->json('access_token')) && $response->json('access_token') !== '') {
            return 'verified';
        }
        if ($response->status() !== 400 || $response->json('error') !== 'invalid_grant') {
            return 'unavailable';
        }

        return DB::transaction(function () use ($snapshot) {
            $current = User::lockForUpdate()->find($snapshot->id);
            // A fresh login may have replaced the encrypted credential during the request.
            if (! $current || $current->getRawOriginal('apple_refresh_token') !== $snapshot->getRawOriginal('apple_refresh_token')) {
                return 'changed';
            }
            $current->tokens()->delete();
            $current->apple_refresh_token = null;
            $current->save();

            return 'invalidated';
        });
    }

    private function secret(string $client): string
    {
        $path = config('apple.key_path');
        abort_unless($client && config('apple.team') && config('apple.key_id') && $path && is_readable($path), 503);

        return JWT::encode(['iss' => config('apple.team'), 'iat' => time(), 'exp' => time() + 300, 'aud' => self::ISSUER, 'sub' => $client], file_get_contents($path), 'ES256', config('apple.key_id'));
    }

    public function revoke(#[\SensitiveParameter] string $token): void
    {
        $client = config('apple.client');
        $response = Http::asForm()->timeout(6)->withoutRedirecting()->post(self::ISSUER.'/auth/revoke', [
            'client_id' => $client, 'client_secret' => $this->secret($client),
            'token' => $token, 'token_type_hint' => 'refresh_token',
        ]);
        abort_unless($response->ok(), 503);
    }

    private function subject(string $token, array $keys, string $client, ?string $nonce): string
    {
        try {
            $header = new \stdClass;
            $claims = JWT::decode($token, JWK::parseKeySet($keys, 'RS256'), $header);
        } catch (\Throwable) {
            abort(401);
        }
        abort_unless(($header->alg ?? null) === 'RS256'
        && ($claims->iss ?? null) === self::ISSUER
        && ($claims->aud ?? null) === $client
        && is_int($claims->exp ?? null) && $claims->exp > time()
        && is_string($claims->sub ?? null) && $claims->sub !== '' && strlen($claims->sub) <= 255
        && ($nonce === null || ($claims->nonce ?? null) === $nonce), 401);

        return $claims->sub;
    }
}
