-- Apply once as the migration owner. Grant membership to separate login roles.
BEGIN;
CREATE ROLE lumend_reader NOLOGIN;
CREATE ROLE lumend_writer NOLOGIN;
CREATE SCHEMA lumend;
REVOKE ALL ON SCHEMA lumend FROM PUBLIC;
GRANT USAGE ON SCHEMA lumend TO lumend_reader, lumend_writer;
SET LOCAL search_path = lumend, pg_catalog;

CREATE DOMAIN positive_u64 AS numeric(20,0) CHECK (VALUE BETWEEN 1 AND 18446744073709551615);
CREATE TABLE sync_state (
  deployment text PRIMARY KEY,
  manifest jsonb NOT NULL CHECK (manifest->>'deployment' IS NOT DISTINCT FROM deployment),
  through bigint CHECK (through > 0),
  close_time bigint CHECK (close_time > 0),
  rpc_cursor text,
  head bigint CHECK (head > 0),
  checked_at bigint,
  status text NOT NULL CHECK (status IN ('starting','syncing','ready','rebuilding','unresolved','error')),
  fault text,
  gaps jsonb NOT NULL DEFAULT '[]',
  rebuild_from bigint,
  next_id positive_u64,
  last_id numeric(20,0) CHECK (last_id BETWEEN 0 AND 18446744073709551615),
  CHECK ((through IS NULL) = (close_time IS NULL)),
  CHECK (through <= head),
  CHECK ((next_id IS NULL) = (last_id IS NULL)),
  CHECK ((next_id IS NULL) = (rebuild_from IS NULL))
);

-- Store exact wire values alongside typed, constrained columns for joins and search.
CREATE TABLE positions (
  deployment text NOT NULL REFERENCES sync_state,
  id positive_u64 NOT NULL,
  data jsonb NOT NULL,
  ledger bigint NOT NULL CHECK (ledger > 0),
  revision positive_u64 GENERATED ALWAYS AS ((data->>'revision')::numeric) STORED NOT NULL,
  kind text GENERATED ALWAYS AS (data->>'kind') STORED NOT NULL CHECK (kind IN ('Request','Offer')),
  maker text GENERATED ALWAYS AS (data->>'maker') STORED NOT NULL,
  borrower text GENERATED ALWAYS AS (data->>'borrower') STORED,
  lender text GENERATED ALWAYS AS (data->>'lender') STORED,
  accepted boolean GENERATED ALWAYS AS (data->>'acceptedAt' IS NOT NULL) STORED NOT NULL,
  expires_at bigint GENERATED ALWAYS AS ((data->>'expiresAt')::bigint) STORED NOT NULL,
  principal bigint GENERATED ALWAYS AS ((data#>>'{terms,principal}')::bigint) STORED NOT NULL CHECK(principal > 0),
  interest bigint GENERATED ALWAYS AS ((data#>>'{terms,interest}')::bigint) STORED NOT NULL CHECK(interest >= 0),
  collateral bigint GENERATED ALWAYS AS ((data#>>'{terms,collateral}')::bigint) STORED NOT NULL CHECK(collateral > 0),
  paid bigint GENERATED ALWAYS AS ((data->>'paid')::bigint) STORED NOT NULL,
  withdrawn bigint GENERATED ALWAYS AS ((data->>'withdrawn')::bigint) STORED NOT NULL,
  released bigint GENERATED ALWAYS AS ((data->>'released')::bigint) STORED NOT NULL,
  claimed bigint GENERATED ALWAYS AS ((data->>'claimedXlm')::bigint) STORED NOT NULL,
  PRIMARY KEY (deployment,id),
  CHECK (withdrawn >= 0 AND withdrawn <= paid AND paid <= principal + interest),
  CHECK (released >= 0 AND claimed >= 0 AND released + claimed <= collateral)
);
CREATE INDEX latest_snapshot ON positions (deployment,ledger);
CREATE INDEX market ON positions (deployment,kind,accepted,id);
CREATE INDEX by_maker ON positions (deployment,maker,id);
CREATE INDEX by_borrower ON positions (deployment,borrower,id);
CREATE INDEX by_lender ON positions (deployment,lender,id);

-- A missing archived record might have no previous snapshot.
CREATE TABLE unresolved (
  deployment text NOT NULL REFERENCES sync_state,
  id positive_u64 NOT NULL,
  attempted timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (deployment,id)
);
CREATE TABLE events (
  deployment text NOT NULL REFERENCES sync_state,
  event_id text COLLATE "C" NOT NULL CHECK (event_id ~ '^[0-9]{19}-[0-9]{10}$'),
  position_id positive_u64 NOT NULL,
  revision positive_u64 NOT NULL,
  ledger bigint NOT NULL CHECK (ledger > 0),
  close_time bigint NOT NULL CHECK (close_time > 0),
  tx_hash text NOT NULL CHECK (tx_hash ~ '^[a-f0-9]{64}$'),
  action text NOT NULL,
  actor text NOT NULL,
  version text NOT NULL CHECK (version = 'v1'),
  raw jsonb NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY (deployment,event_id),
  UNIQUE (deployment,position_id,revision)
);
GRANT SELECT ON ALL TABLES IN SCHEMA lumend TO lumend_reader, lumend_writer;
GRANT INSERT ON events TO lumend_writer;
GRANT INSERT, UPDATE ON positions, sync_state TO lumend_writer;
GRANT INSERT, UPDATE, DELETE ON unresolved TO lumend_writer;
COMMIT;
