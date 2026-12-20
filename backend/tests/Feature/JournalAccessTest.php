<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class JournalAccessTest extends TestCase
{
    use DatabaseTransactions;

    public function test_all_journal_routes_require_authentication_and_an_open_membership(): void
    {
        $routes = [
            'contributions' => ['GET'],
            'seen' => ['POST'],
            'journey' => ['GET'],
            'statistics' => ['GET'],
            'collection' => ['GET'],
            'activities' => ['GET', 'POST'],
            'activities/1' => ['GET', 'PATCH', 'DELETE'],
        ];
        foreach ([401, 403] as $status) {
            if ($status === 403) {
                Sanctum::actingAs(User::create(['apple_subject' => 'journal:no-group', 'display_name' => 'Guest']));
            }
            foreach ($routes as $path => $methods) {
                foreach ($methods as $method) {
                    $this->json($method, '/api/v1/journal/1/'.$path)->assertStatus($status);
                }
            }
        }
    }
}
