import os
import sqlite3
from collections.abc import Iterator
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  x REAL NOT NULL, y REAL NOT NULL,
  width REAL NOT NULL, height REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS functions (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('todo','in_progress','done','on_hold')),
  x REAL NOT NULL, y REAL NOT NULL,
  role TEXT NOT NULL, returns TEXT NOT NULL, notes TEXT NOT NULL,
  params TEXT NOT NULL, apis TEXT NOT NULL, checklist TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  source_id TEXT NOT NULL REFERENCES functions(id) ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES functions(id) ON DELETE CASCADE,
  UNIQUE (source_id, target_id)
);
CREATE TABLE IF NOT EXISTS steps (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  source_id TEXT NOT NULL REFERENCES functions(id) ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES functions(id) ON DELETE CASCADE,
  UNIQUE (source_id, target_id)
);
CREATE TABLE IF NOT EXISTS plugins (
  id TEXT PRIMARY KEY,
  manifest TEXT NOT NULL,
  locales TEXT NOT NULL,
  code TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS plugin_values (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  plugin_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (project_id, plugin_id, key)
);
CREATE TABLE IF NOT EXISTS auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_hash TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS files_project ON files(project_id);
CREATE INDEX IF NOT EXISTS functions_file ON functions(file_id);
CREATE INDEX IF NOT EXISTS calls_project ON calls(project_id);
CREATE INDEX IF NOT EXISTS steps_project ON steps(project_id);
"""

# Columns that came later. A database or backup from before then gets them when the app starts.
ADDED = (
    ("projects", "kind", "TEXT NOT NULL DEFAULT 'functions'"),
    ("functions", "sequence", """TEXT NOT NULL DEFAULT '{"apis": [], "steps": []}'"""),
)


def db_path() -> Path:
    return Path(os.environ.get("CRESCODE_DB", "/data/crescode.db"))


def connect() -> sqlite3.Connection:
    # Transactions are opened explicitly with BEGIN IMMEDIATE by the routes.
    conn = sqlite3.connect(db_path(), isolation_level=None, check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    db_path().parent.mkdir(parents=True, exist_ok=True)
    conn = connect()
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.executescript(SCHEMA)
        for table, column, definition in ADDED:
            if column not in {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
    finally:
        conn.close()


def get_db() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()  # an open transaction is rolled back here
