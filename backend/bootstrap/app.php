<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\SetCacheHeaders;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(api: __DIR__.'/../routes/api.php', commands: __DIR__.'/../routes/console.php')
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->redirectGuestsTo(fn () => null);
        $middleware->api(append: [SetCacheHeaders::class.':no_store;private']);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn () => true);
        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }
            if ($e instanceof ValidationException) {
                return response()->json(['message' => 'Check the submitted fields.', 'errors' => $e->errors()], 422);
            }
            $status = $e instanceof HttpExceptionInterface ? $e->getStatusCode() : ($e instanceof AuthenticationException ? 401 : 500);
            $message = match ($status) {
                401 => 'Sign in again.',403 => 'Access denied.',404 => 'Not found.',409 => 'Refresh and try again.',429 => 'Please wait before retrying.',503 => 'Service unavailable.',default => 'Request failed.'
            };

            return response()->json(['message' => $message], $status, $e instanceof HttpExceptionInterface ? $e->getHeaders() : []);
        });
        $exceptions->report(function (Throwable $e) {
            if (! app()->runningInConsole() && request()->is('api/*')) {
                logger()->error('API request failed', ['exception' => $e::class]);

                return false;
            }
        });
    })->create();
