# Product backlog

## A shared BlipIt home and separate homes for each sport

**Status** — Backlog. Domain names, timing and the migration plan still need an owner decision. Leave the existing domains and storage in place until then.

- Make `blipit.net` the sports directory. Give Baseball Legends and Hockey Dynasty their own subdomains. Possible names are `baseball.blipit.net` and `hockey.blipit.net`.
- Inventory every storage location and schema in the current Legends app. Include teams, edited players, stable identities, unfinished games, leagues, season history, career records, settings and any locally stored media.
- Ship the migration tool on the existing origin before moving Legends. A new subdomain cannot directly read the old origin’s browser storage. Keep a reachable migration page on the original domain after launch. Include an export and import route for offline installs and other devices.
- Require explicit user action, restrict any cross-window transfer to the intended origins and avoid putting saves in URLs, analytics or logs. Keep data local where possible. Validate schema, sizes, identifiers and relationships before import. Offer a backup, conflict handling, an idempotent retry and a rollback path. Never erase the originals automatically.
- Test populated and empty destination profiles, duplicate teams, interrupted transfers, quota failures, older save formats and offline service workers. Verify the same saved lineup, scores, standings and resumable play after migration on desktop and phone.
- Coordinate routes, old bookmarks, install manifests, service worker scopes, release checks, production aliases and support links across both projects. Keep the migration path available for returning users. Verify the hub and games independently before changing domains.
