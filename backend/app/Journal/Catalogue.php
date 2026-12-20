<?php

namespace App\Journal;

final class Catalogue
{
    private static function choices(): array
    {
        static $choices;

        return $choices ??= json_decode(file_get_contents(__DIR__.'/catalogue.json'), true, flags: JSON_THROW_ON_ERROR);
    }

    public static function genres(): array
    {
        return self::choices()['genres'];
    }

    public static function exercises(): array
    {
        return self::choices()['exercises'];
    }
}
