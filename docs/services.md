# Operating Lumend on Testnet

Use one approved revision and the [verified deployment pair](deploy-testnet.md). These are operator steps. A passing build alone does not create any cloud resources.

## Database

Use the **Lumend** database only. Confirm its project reference in the Supabase dashboard before connecting. Use a PostgreSQL client at least as new as the server, the session pooler on port 5432, `PGSSLMODE=verify-full` and `PGSSLROOTCERT` pointing to the CA downloaded from the project. Keep credentials in a protected password file or secret manager. Do not log URLs.

On an empty target check `select current_database(), current_user, to_regnamespace('lumend')`. Apply `psql -X -v ON_ERROR_STOP=1 -f apps/worker/sql/001_index.sql` once as the migration owner. In that same project use an interactive psql session to create two distinct service accounts and set passwords without putting them in shell history.

```sql
CREATE ROLE lumend_api LOGIN INHERIT;
CREATE ROLE lumend_worker LOGIN INHERIT;
GRANT lumend_reader TO lumend_api;
GRANT lumend_writer TO lumend_worker;
\password lumend_api
\password lumend_worker
```

Verify each connection with `select current_user, has_table_privilege(current_user,'lumend.positions','select'), has_table_privilege(current_user,'lumend.positions','update')`. Expect true/false for the reader and true/true for the writer. Do not expose the schema via the Supabase public API.

## Runtime

* Set `LUMEND_DEPLOYMENTS` on both services to the same single-line public JSON array. Set the respective database URL to a plain PostgreSQL URI from the pooler connection panel with the dedicated username (including the project suffix) and percent-encoded password. Remove URL query options. Use the CA PEM as `READ_DATABASE_CA` or `WORKER_DATABASE_CA` respectively. Literal backslash-n line breaks are accepted. Remote TLS checks cannot be disabled via URL.
* Worker on the non-root VPS account with user systemd and lingering enabled. Place the checkout in `~/lumend`, Node from `.nvmrc` under `~/.local/lumend-node`, and run `pnpm install --frozen-lockfile` with that Node version, including tsx. Put only worker settings in `~/.config/lumend/worker.env` (directory 0700, file 0600, one single-quoted value per line). Use `WORKER_DATABASE_URL` via the **session** pooler for advisory locks. Copy [the unit](../ops/lumend-indexer.service) to `~/.config/systemd/user/`. Run `systemctl --user daemon-reload` then `systemctl --user enable --now lumend-indexer.service`. Check `systemctl --user is-active lumend-indexer` and `journalctl --user -u lumend-indexer -n 25`.
* Vercel uses the Next.js preset, Node 24, root `apps/web`, workspace source inclusion, default install/build and production HTTPS. Use only the reader credentials in `READ_DATABASE_URL` (transaction pooler on 6543). Keep secrets out of public variables, preview builds and client bundles. The worker, database admin and deployer credentials never belong in Vercel.

Read `/api/deployments` and `/api/health?deployment=KEY` over HTTPS for **each** key. Verify contract ID, profile and network. Require current freshness and zero lag. Record coverage and investigate unresolved positions. Restart the worker and recheck that the processed ledger never moves back. If a provider fails, set `STELLAR_RPC_URL` to a trusted Testnet provider, restart and compare again. A wrong network or regressed ledger must not replace the saved state. Check [storage lifetime](deploy-testnet.md#verify-and-monitor) before rehearsals. Stop the worker and roll back application releases if either profile fails verification. Preserve both checkpoints and the manifest.

## Recovery

From a separate trusted machine set libpq variables for the session pooler including `PGHOST`, `PGDATABASE`, `PGUSER`, verified TLS and protected password file. Run `bash ops/backup.sh /private/new-backup-directory` before a rollout and retain the completed dump with the matching public manifest and revision off the worker host. Only the Lumend schema is included.

Restore into a **new isolated database** with the reader and writer groups already defined. Run `pg_restore --exit-on-error --no-owner -d NEW_DATABASE /private/new-backup-directory/lumend.dump`. Confirm the grants above. Start one worker on the restored copy with the same manifest. Compare processed ledgers, position revisions, paid, released, claimed and withdrawn amounts at matching checkpoints. Check history gaps separately if RPC retention elapsed. Switch traffic only after verification. Never restore over the running database.

`pnpm check:abi` exercises the same backup and restore commands on a private Unix socket, with local Wasm events and simulated provider failure. Hosting, pooler permissions, restart and HTTPS still require live checks.
