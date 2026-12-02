<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /**
     * Tests wipe their database, so stop before anything runs unless it is a
     * test database (name ending in _test, set in phpunit.xml). This also
     * catches a cached config (php artisan config:cache), which would make
     * Laravel ignore phpunit.xml and use the real database.
     */
    public function createApplication()
    {
        $app = parent::createApplication();

        $config = $app['config'];
        $connection = $config->get('database.default');
        $database = (string) $config->get("database.connections.{$connection}.database");

        if (! str_ends_with($database, '_test') || $config->get("database.connections.{$connection}.url")) {
            throw new RuntimeException(
                "Refusing to run tests on database '{$database}' ({$connection}): tests wipe their database. "
                .'Use crowdfund_test (see phpunit.xml and scripts/setup-test-db.sh), and run "php artisan config:clear" if the config is cached.'
            );
        }

        return $app;
    }
}
