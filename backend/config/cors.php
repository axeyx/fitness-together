<?php

return [
    'paths' => ['api/*'],
    'allowed_methods' => ['GET', 'POST', 'PATCH', 'DELETE'],
    'allowed_origins' => ['capacitor://localhost'],
    'allowed_headers' => ['Authorization', 'Accept', 'Content-Type'],
    'supports_credentials' => false,
];
