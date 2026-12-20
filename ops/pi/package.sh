#!/bin/bash
# Build outside the checkout. Only approved application files go to the server.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
work=$(mktemp -d "$PWD/.local/move-release.XXXXXX")
trap 'rm -rf "$work"' EXIT
(cd backend && COPYFILE_DISABLE=1 tar --no-xattrs -cf - app bootstrap/app.php bootstrap/providers.php config database/migrations routes public/index.php artisan composer.json composer.lock) | tar -xf - -C "$work"
mkdir -p "$work/bootstrap/cache"
(cd "$work" && composer install --quiet --no-dev --no-interaction --no-scripts --no-plugins --optimize-autoloader)
test ! -e "$work/vendor/phpunit"
test ! -e "$work/.env"
COPYFILE_DISABLE=1 tar --no-xattrs -czf .local/move-release.tgz -C "$work" .
