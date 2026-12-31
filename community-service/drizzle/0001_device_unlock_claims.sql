CREATE TABLE IF NOT EXISTS device_unlock_claims (
  claim_hash TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  claimed_at INTEGER NOT NULL
);
