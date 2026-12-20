<?php

namespace Tests\Feature;

use App\Models\User;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SessionTest extends TestCase
{
    use DatabaseTransactions;

    private string $path;

    private string $private = '';

    private string $exchange;

    public function test_apple_revocation_signs_out_all_devices_but_keeps_account(): void
    {
        $this->deleteJson('/api/v1/auth/sessions')->assertUnauthorized();
        $first = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->json('token');
        $second = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->json('token');
        $other = User::create(['apple_subject' => 'different'])->createToken('ios')->plainTextToken;
        $this->withToken($first)->deleteJson('/api/v1/auth/sessions')->assertNoContent();
        foreach ([$first, $second] as $token) {
            auth()->forgetGuards();
            $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
        }
        auth()->forgetGuards();
        $this->withToken($other)->getJson('/api/v1/me')->assertOk();
        $this->assertDatabaseHas('users', ['apple_subject' => 'person']);
    }

    public function test_daily_grant_check_only_invalidates_explicit_rejections(): void
    {
        $first = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->json('token');
        $second = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->json('token');
        $user = User::where('apple_subject', 'person')->firstOrFail();
        $this->artisan('apple:check-sessions')->assertFailed();
        $this->assertSame(2, $user->tokens()->count());
        $this->artisan('apple:check-sessions')->assertSuccessful();
        $this->assertSame(2, $user->tokens()->count());
        $this->artisan('apple:check-sessions')->assertSuccessful();
        $this->assertNull($user->fresh()->apple_refresh_token);
        foreach ([$first, $second] as $token) {
            auth()->forgetGuards();
            $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
        }
        $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->assertJsonPath('data.id', $user->id);
    }

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->path = tempnam(sys_get_temp_dir(), 'fj-key');
        $ec = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        openssl_pkey_export_to_file($ec, $this->path);
        config(['apple.client' => 'journal.test', 'apple.key_path' => $this->path, 'apple.key_id' => 'dev', 'apple.team' => 'local']);
        $rsa = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_RSA, 'private_key_bits' => 2048]);
        openssl_pkey_export($rsa, $this->private);
        $parts = openssl_pkey_get_details($rsa)['rsa'];
        $key = ['kid' => 'test', 'alg' => 'RS256', 'kty' => 'RSA', 'n' => JWT::urlsafeB64Encode($parts['n']), 'e' => JWT::urlsafeB64Encode($parts['e'])];
        $refresh = Http::sequence()->pushStatus(503)->push(['access_token' => 'valid'])->push(['error' => 'invalid_grant'], 400);
        Http::fake([
            'https://appleid.apple.com/auth/keys' => Http::response(['keys' => [$key]]),
            'https://appleid.apple.com/auth/token' => fn ($req) => $req['grant_type'] === 'refresh_token' ? $refresh($req) : ($req['code'] === 'valid' ? Http::response(['id_token' => $this->exchange, 'refresh_token' => 'private-refresh']) : Http::response(['error' => 'invalid_grant'], 400)),
        ]);
    }

    protected function tearDown(): void
    {
        if (isset($this->path)) {
            unlink($this->path);
        }
        parent::tearDown();
    }

    private function credentials(array $changes = []): array
    {
        $nonce = $this->postJson('/api/v1/auth/challenge')->assertOk()->json('nonce');
        $claims = ['sub' => 'person', 'aud' => 'journal.test', 'iss' => 'https://appleid.apple.com', 'iat' => time(), 'exp' => time() + 180, 'nonce' => $nonce];
        $this->exchange = JWT::encode($claims, $this->private, 'RS256', 'test');

        return ['nonce' => $nonce, 'authorization_code' => 'valid', 'identity_token' => JWT::encode($changes + $claims, $this->private, 'RS256', 'test')];
    }

    public function test_daily_cleanup_removes_only_expired_session_hashes(): void
    {
        $user = User::create(['apple_subject' => 'prune']);
        $user->createToken('expired', ['*'], now()->subMinute());
        $user->createToken('active', ['*'], now()->addDay());
        $this->artisan('sanctum:prune-expired --hours=0')->assertSuccessful();
        $this->assertSame(['active'], $user->tokens()->pluck('name')->all());
    }

    public function test_verified_identity_sessions_and_logout(): void
    {
        $body = $this->credentials(['email' => 'relay@privaterelay.appleid.com']);
        $this->postJson('/api/v1/auth/apple', $body + ['display_name' => 'Pat'])->assertUnprocessable();
        $first = $this->postJson('/api/v1/auth/apple', $body)->assertOk()->assertJsonPath('data.display_name', null);
        $this->postJson('/api/v1/auth/apple', $body)->assertUnauthorized();
        $this->withToken($first->json('token'))->getJson('/api/v1/me')->assertExactJson(['data' => ['id' => $first->json('data.id'), 'display_name' => null, 'group' => null, 'consent' => ['terms' => false, 'withdrawn' => false, 'fitness' => false, 'revision' => 0]]]);
        $this->postJson('/api/v1/me/consent', ['version' => User::NOTICE, 'revision' => 0, 'age_eligible' => true, 'age_terms' => true, 'fitness' => true])->assertOk();
        auth()->forgetGuards();
        $this->patchJson('/api/v1/me', ['display_name' => 'Pat'])->assertOk();
        $second = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->assertJsonPath('data.id', $first->json('data.id'))->assertJsonPath('data.display_name', 'Pat');
        $this->assertNotSame('private-refresh', DB::table('users')->where('apple_subject', 'person')->value('apple_refresh_token'));
        $this->deleteJson('/api/v1/auth/session')->assertNoContent();
        auth()->forgetGuards();
        $this->getJson('/api/v1/me')->assertUnauthorized();
        $this->withToken($second->json('token'))->getJson('/api/v1/me')->assertOk();
    }

    public function test_deletion_retries_failed_apple_revocation_without_restoring_account(): void
    {
        Http::fake(['https://appleid.apple.com/auth/revoke' => Http::sequence()->pushStatus(503)->pushStatus(200)]);
        $token = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->json('token');
        $otherDevice = $this->postJson('/api/v1/auth/apple', $this->credentials())->assertOk()->json('token');
        $this->assertNotSame($token, $otherDevice);
        $this->withToken($otherDevice)->getJson('/api/v1/me')->assertOk();
        auth()->forgetGuards();
        $this->withToken($token)->deleteJson('/api/v1/me', ['confirm' => 'DELETE'])->assertNoContent();
        $this->assertDatabaseMissing('users', ['apple_subject' => 'person']);
        // Both devices lose access even while Apple's revocation endpoint is unavailable.
        foreach ([$token, $otherDevice] as $session) {
            auth()->forgetGuards();
            $this->withToken($session)->getJson('/api/v1/me')->assertUnauthorized();
        }
        $pending = DB::table('pending_revocations')->latest('id')->first();
        $this->assertNotNull($pending);
        $this->assertStringNotContainsString('private-refresh', $pending->credential);
        $this->artisan('privacy:retry')->assertSuccessful();
        $this->assertDatabaseMissing('pending_revocations', ['id' => $pending->id]);
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/auth/revoke') && $r['token'] === 'private-refresh' && $r['token_type_hint'] === 'refresh_token');
    }

    public function test_bad_claims_and_signature(): void
    {
        foreach ([['iss' => 'wrong'], ['aud' => 'wrong'], ['exp' => time() - 1], ['nonce' => 'wrong'], ['sub' => 'mismatch']] as $change) {
            $this->postJson('/api/v1/auth/apple', $this->credentials($change))->assertUnauthorized();
        }
    }

    public function test_invalid_signature(): void
    {
        $body = $this->credentials();
        $body['identity_token'] .= 'tampered';
        $this->postJson('/api/v1/auth/apple', $body)->assertUnauthorized();
        $this->assertDatabaseMissing('users', ['apple_subject' => 'person']);
    }

    public function test_unknown_fields_expired_challenge_and_failed_exchange(): void
    {
        $body = $this->credentials();
        $this->postJson('/api/v1/auth/apple', $body + ['apple_subject' => 'fake'])->assertUnprocessable();
        $this->travel(6)->minutes();
        $this->postJson('/api/v1/auth/apple', $body)->assertUnauthorized();
        $this->travelBack();
        $this->postJson('/api/v1/auth/apple', ['authorization_code' => 'invalid'] + $this->credentials())->assertUnauthorized();
    }

    public function test_bearer_only_and_name_ownership(): void
    {
        $this->getJson('/api/v1/health')->assertExactJson(['status' => 'ok']);
        $this->getJson('/api/v1/me')->assertUnauthorized();
        $user = $this->consentingUser(['apple_subject' => 'owner']);
        $this->withToken($user->createToken('expired', ['*'], now()->subMinute())->plainTextToken)->getJson('/api/v1/me')->assertUnauthorized();
        Sanctum::actingAs($user);
        $this->patchJson('/api/v1/me', ['display_name' => 'Jo', 'id' => 2])->assertUnprocessable();
        $this->patchJson('/api/v1/me', ['display_name' => 'Jo'])->assertJsonPath('data.display_name', 'Jo');
        $this->assertSame('Jo', $user->fresh()->display_name);
    }

    public function test_throttle_and_cors(): void
    {
        $this->withHeader('Origin', 'https://unrelated.invalid')->getJson('/api/v1/health')->assertHeader('Access-Control-Allow-Origin', 'capacitor://localhost');
        $this->withHeader('Origin', 'capacitor://localhost')->getJson('/api/v1/health')->assertHeader('Access-Control-Allow-Origin', 'capacitor://localhost');
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/v1/auth/challenge')->assertOk();
        }
        $this->postJson('/api/v1/auth/challenge')->assertTooManyRequests();
    }
}
