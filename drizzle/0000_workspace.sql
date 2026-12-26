CREATE TABLE IF NOT EXISTS aster_workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL,
  revision INTEGER NOT NULL,
  roster TEXT NOT NULL,
  invites TEXT NOT NULL,
  payload TEXT NOT NULL
);
