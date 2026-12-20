# Axeyx host operations

These are the host-specific deployment files used on 19 December 2026. The two installation scripts expect the original system configuration and rollback copies. They deliberately refuse to repeat the migration. Keep the originals and database dumps private on the Pi.

## Monitoring

The existing midnight server-monitor job records eleven systemd service states, UFW status and the detailed firewall assessment for the historical dashboard. An independent server-health.timer starts 45 seconds after boot and updates a small operator-only snapshot every minute. It runs separately from cron so it can report a stopped cron service. The main dashboard still works for authenticated guests. The health and moderation endpoints require the administrator.

The live panel checks the CrowdSec startup marker, service and enablement state and whether a firewall bouncer pulled in the last two minutes. It flags unavailable or stale data after three minutes. A fresh pull alone does not establish coverage. Verify with `sudo server-monitor --check-firewall` and inspect acquisition metrics with `sudo cscli metrics show acquisition`. If rollback disabled blocking, investigate the maintenance log and confirm UFW, the administrative LAN allowlist and fresh SSH access before any reactivation. The dashboard never changes firewall state.

The update count uses cached APT metadata, including held-back packages. The backup timestamp covers only Move Together encrypted database snapshots. A missing or older-than-26-hour snapshot displays a warning. Inspect `sudo journalctl -u server-health.service` on failure. The systemd unit allows writes to the snapshot directory and the CrowdSec data directory because the installed cscli checks database permissions on startup.

## WordPress

HDIA runs through hdia-php.service, pool settings in /etc/hdia/fpm.conf and socket /run/hdia/php.sock. Only the hdia worker account can read the group-restricted WordPress configuration, apart from root. The read-only site has a writable uploads subtree and a private temporary directory. Caddy can serve public files and access the socket. Filtered Caddy journal logging omits query strings, cookies, authorization and referrer headers.

For rollback inspect /root/axeyx-before-isolation first. Restore the saved hdia.conf to the original PHP 8.4 pool directory, validate it, and reload php8.4-fpm. Restore the original wp-config.php group and uploads ownership to www-data. Restore the previous hdia.caddy, validate Caddy and reload it. Confirm the WordPress home page renders before stopping the isolated pool. Preserve later uploads and database changes. Restoring database data requires separate approval.

For a dashboard rollback compare the current files with the original monitoring.caddy, index.html, server-monitor and server-maintenance in the same private directory. Preserve intervening changes. Validate and reload Caddy, then disable only server-health.timer if retiring the live panel. Leave CrowdSec protection and the Move Together moderation job in place.

## Maintenance

Run `sudo server-maintenance --check` before maintenance. The existing upgrade worker takes a local Move Together backup before upgrading. Extra application checks run after the emergency recovery timer is cancelled. Inspect /var/log/server-maintenance/latest/maintenance.log and review pending package changes separately. Do not force package removals or override the ProxyMed repository pins. Check each site's baseline response, Move Together health, WordPress content, the current dashboard, failed units and CrowdSec coverage after reboot.

Run `node ops/host/check-health.mjs` on the Mac for the synthetic panel tests. Test warning states with fixtures instead of disabling live firewall protection.

## Maintenance record · 19 December 2026

The standard no-removal upgrade installed 21 updates including CrowdSec 1.8.3. The pre-reboot comparison covered 15,230 active ban values with no missing or short-lived entries. The recovery timer was cancelled normally. The Pi rebooted successfully and all nine HTTP baselines matched. Both the dashboard timer and cron resumed. Move Together returned 200 for health and 401 for unauthenticated account access.

Thirteen packages remained at the installed versions. Three camera updates would replace libcamera0.7 with libcamera0.8. Ten PHP 8.5 packages for ProxyMed require newer shared php-common and libpcre2-8-0 than the configured package policy permits. Keep this dependency decision separate from routine maintenance. The PHP 8.4 pools serve HDIA and Move Together independently.

A private test generation of the daily report contained all eleven services. The preceding day's historical data was partial because one access entry could not be parsed and an older alert had incomplete ban details. No historical report was overwritten.

The post-reboot server-maintenance preflight passed. The firewall comparison again covered all 15,230 active values with no short lifetimes. Two successive health timer runs completed. The snapshot showed all eleven services active with no sync warning, no pending reboot and a current backup. Caddy and www-data could no longer read wp-config.php.
