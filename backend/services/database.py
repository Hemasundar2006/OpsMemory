"""Local SQLite storage for operational records (not Hindsight memories)."""
from contextlib import contextmanager
from pathlib import Path
import os
import sqlite3
import logging
import tempfile
from functools import lru_cache

DEFAULT_PATH = Path(__file__).resolve().parents[1] / "data" / "opsmemory.db"


@lru_cache(maxsize=1)
def _temporary_directory():
    logging.getLogger("uvicorn.error").warning(
        "Temporary SQLite storage enabled. Tickets will be lost on restart or redeploy."
    )
    return tempfile.TemporaryDirectory(prefix="opsmemory-")


def database_path():
    mode = os.getenv("OPSMEMORY_STORAGE", "persistent").strip().lower()
    if mode == "temporary":
        return Path(_temporary_directory().name) / "opsmemory.db"
    if mode != "persistent":
        raise RuntimeError("OPSMEMORY_STORAGE must be persistent or temporary.")
    return Path(os.getenv("OPSMEMORY_DB_PATH") or DEFAULT_PATH)


@contextmanager
def connect(path=None):
    path = Path(path) if path is not None else database_path()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(path, timeout=5)
    except (OSError, sqlite3.OperationalError) as exc:
        raise RuntimeError(
            f"Cannot open SQLite database at {path}. Check that OPSMEMORY_DB_PATH "
            "points to a file on a writable mounted disk. For a disposable demo "
            "only, set OPSMEMORY_STORAGE=temporary (data lost on restart)."
        ) from exc
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def init_database(path=None):
    with connect(path) as con:
        con.executescript("""
        BEGIN;
        CREATE TABLE IF NOT EXISTS services (
            id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL UNIQUE, owner TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS incidents (
            id TEXT PRIMARY KEY NOT NULL, service_id TEXT NOT NULL REFERENCES services(id),
            title TEXT NOT NULL, symptoms TEXT NOT NULL, severity TEXT NOT NULL
                CHECK (severity IN ('SEV-1','SEV-2','SEV-3','SEV-4')),
            status TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','investigating','resolved')),
            root_cause TEXT, resolution TEXT, resolved_at TEXT, hindsight_document_id TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS runbooks (
            id TEXT PRIMARY KEY NOT NULL, service_id TEXT NOT NULL REFERENCES services(id),
            title TEXT NOT NULL, instructions TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents(id),
            verdict TEXT NOT NULL CHECK (verdict IN ('helpful','partly_helpful','not_helpful')),
            notes TEXT NOT NULL DEFAULT '', actual_root_cause TEXT, successful_action TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_incidents_service_status ON incidents(service_id, status);
        CREATE INDEX IF NOT EXISTS idx_runbooks_service ON runbooks(service_id);
        CREATE INDEX IF NOT EXISTS idx_feedback_incident ON feedback(incident_id);
        COMMIT;
        """)
