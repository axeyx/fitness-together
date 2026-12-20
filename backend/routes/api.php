<?php

use App\Http\Controllers\ActivityController;
use App\Http\Controllers\ContributionController;
use App\Http\Controllers\GroupController;
use App\Http\Controllers\PrivacyController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\SessionController;
use App\Http\Middleware\JournalAccess;
use App\Http\Middleware\RequiresConsent;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('health', fn () => ['status' => 'ok']);
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('auth/challenge', [SessionController::class, 'challenge']);
        Route::post('auth/apple', [SessionController::class, 'login']);
    });
    Route::middleware(['auth:sanctum', 'throttle:90,1'])->group(function () {
        Route::middleware(RequiresConsent::class)->group(function () {
            Route::patch('me', [SessionController::class, 'update']);
            Route::get('me/blocks', [PrivacyController::class, 'blocks']);
            Route::delete('me/blocks/{block}', [PrivacyController::class, 'unblock'])->whereNumber('block');
            Route::post('group/{period}/reports', [PrivacyController::class, 'report'])->whereNumber('period')->middleware('throttle:10,1,reports');
            Route::post('group/{period}/blocks', [PrivacyController::class, 'block'])->whereNumber('period')->middleware('throttle:5,1,blocks');
            Route::middleware(JournalAccess::class)->prefix('journal/{period}')->whereNumber('period')->group(function () {
                Route::get('contributions', ContributionController::class)->name('journal.goals.contributions');
                Route::get('collection', [ContributionController::class, 'collection'])->name('journal.goals.collection');
                Route::get('journey', [ReportController::class, 'journey'])->name('journal.goals.journey');
                Route::post('seen', [ContributionController::class, 'seen']);
                Route::get('statistics', [ReportController::class, 'statistics']);
                Route::controller(ActivityController::class)->prefix('activities')->group(function () {
                    Route::get('/', 'index');
                    Route::post('/', 'save')->middleware('throttle:20,1,activity');
                    Route::prefix('{activity}')->whereNumber('activity')->group(function () {
                        Route::get('/', 'show');
                        Route::patch('/', 'save')->middleware('throttle:20,1,activity');
                        Route::delete('/', 'destroy');
                    });
                });
            });
            Route::controller(GroupController::class)->prefix('group')->name('group.')->group(function () {
                Route::get('catalogue', 'catalogue')->name('catalogue');
                Route::post('/', 'create')->name('create')->middleware('throttle:10,1,create-group');
                Route::post('join', 'join')->name('join')->middleware('throttle:10,1,join-group');
                Route::prefix('{period}')->whereNumber('period')->group(function () {
                    Route::get('members', 'members')->name('members');
                    Route::patch('/', 'update')->name('update');
                    Route::delete('/', 'leave')->name('leave');
                    Route::post('invitations', 'invite')->name('invite')->middleware('throttle:10,1,issue-invite');
                    Route::delete('invitations/{invitation}', 'revoke')->name('revoke')->whereNumber('invitation');
                });
            });
        });
        Route::controller(PrivacyController::class)->group(function () {
            Route::post('me/consent', 'consent')->middleware('throttle:10,1,consent');
            Route::delete('me/consent', 'withdraw')->middleware('throttle:5,1,withdraw');
            Route::get('me/export', 'export')->middleware('throttle:5,1,export');
            Route::delete('me', 'destroy')->middleware('throttle:5,1,delete-account');
        });
        Route::get('me', [SessionController::class, 'show']);
        Route::delete('auth/session', [SessionController::class, 'logout']);
        Route::delete('auth/sessions', [SessionController::class, 'logoutAll']);
    });
});
