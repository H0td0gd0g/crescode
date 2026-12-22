import json
import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import StringConstraints

from ..db import get_db
from ..errors import ApiError
from ..plugin_file import MAX_ZIP, PluginFile, invalid, read_plugin
from ..schemas import Model
from . import projects

router = APIRouter(prefix="/api/plugins")
Db = Annotated[sqlite3.Connection, Depends(get_db)]


class Plugin(PluginFile):
    enabled: bool


class Enabled(Model):
    enabled: bool


class Value(Model):
    key: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    value: Annotated[str, StringConstraints(max_length=2000)]


async def uploaded(request: Request) -> PluginFile:
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_ZIP:
            raise invalid()
    return read_plugin(bytes(data))


Uploaded = Annotated[PluginFile, Depends(uploaded)]


def to_plugin(row: sqlite3.Row) -> Plugin:
    return Plugin(
        manifest=json.loads(row["manifest"]),
        locales=json.loads(row["locales"]),
        code=row["code"],
        enabled=bool(row["enabled"]),
    )


def find(db: sqlite3.Connection, plugin_id: str) -> Plugin:
    row = db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,)).fetchone()
    if row is None:
        raise ApiError(404, "PLUGIN_NOT_FOUND")
    return to_plugin(row)


@router.get("")
def list_plugins(db: Db) -> list[Plugin]:
    return [to_plugin(r) for r in db.execute("SELECT * FROM plugins ORDER BY id")]


@router.post("/inspect")
def inspect_plugin(plugin: Uploaded) -> PluginFile:
    """Reads the file without installing it, so the user can see what it is first."""
    return plugin


@router.post("", status_code=201)
def install_plugin(plugin: Uploaded, db: Db) -> Plugin:
    """Installs a plugin, or replaces the version already there."""
    db.execute(
        "INSERT INTO plugins (id, manifest, locales, code, enabled) VALUES (?,?,?,?,1) "
        "ON CONFLICT (id) DO UPDATE SET manifest = excluded.manifest, "
        "locales = excluded.locales, code = excluded.code, enabled = 1",
        (
            plugin.manifest.id,
            plugin.manifest.model_dump_json(by_alias=True),
            json.dumps(plugin.locales, ensure_ascii=False),
            plugin.code,
        ),
    )
    return find(db, plugin.manifest.id)


@router.patch("/{plugin_id}")
def set_enabled(plugin_id: str, body: Enabled, db: Db) -> Plugin:
    db.execute("UPDATE plugins SET enabled = ? WHERE id = ?", (body.enabled, plugin_id))
    return find(db, plugin_id)


@router.delete("/{plugin_id}", status_code=204)
def remove_plugin(plugin_id: str, db: Db) -> None:
    if db.execute("DELETE FROM plugins WHERE id = ?", (plugin_id,)).rowcount == 0:
        raise ApiError(404, "PLUGIN_NOT_FOUND")


@router.get("/{plugin_id}/values/{project_id}")
def get_values(plugin_id: str, project_id: str, db: Db) -> dict[str, str]:
    """What the user entered in the plugin's views, for one project."""
    projects.find(db, project_id)
    rows = db.execute(
        "SELECT key, value FROM plugin_values WHERE plugin_id = ? AND project_id = ?",
        (plugin_id, project_id),
    )
    return {r["key"]: r["value"] for r in rows}


@router.put("/{plugin_id}/values/{project_id}", status_code=204)
def set_value(plugin_id: str, project_id: str, body: Value, db: Db) -> None:
    """Values outlive the plugin, so removing it by mistake loses nothing."""
    db.execute("BEGIN IMMEDIATE")
    find(db, plugin_id)
    projects.find(db, project_id)
    if body.value:
        db.execute(
            "INSERT INTO plugin_values (project_id, plugin_id, key, value) VALUES (?,?,?,?) "
            "ON CONFLICT (project_id, plugin_id, key) DO UPDATE SET value = excluded.value",
            (project_id, plugin_id, body.key, body.value),
        )
    else:
        db.execute(
            "DELETE FROM plugin_values WHERE project_id = ? AND plugin_id = ? AND key = ?",
            (project_id, plugin_id, body.key),
        )
    db.execute("COMMIT")
