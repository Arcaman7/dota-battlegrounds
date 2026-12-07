CREATE TABLE IF NOT EXISTS tri_room (
  id INTEGER PRIMARY KEY CHECK(id=1),
  revision INTEGER NOT NULL DEFAULT 0,
  state TEXT,
  mutation TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tri_receipts (
  token TEXT NOT NULL,
  command_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(token,command_id)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tri_receipts_by_age ON tri_receipts(updated_at);
