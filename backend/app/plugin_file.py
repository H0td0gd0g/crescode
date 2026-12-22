"""Reads a plugin ZIP: plugin.json, main.js, ja.json and en.json, optionally inside one folder."""

import io
import json
import zipfile
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, ValidationError, model_validator

from .errors import ApiError
from .schemas import Model

API_VERSION = 1
MAX_ZIP = 2_000_000
MAX_FILE = 1_000_000
FILES = ("plugin.json", "main.js", "ja.json", "en.json")

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,49}$")]
Key = Annotated[str, StringConstraints(min_length=1, max_length=100)]


class Contribution(Model):
    id: Slug
    label: Key  # a key in ja.json and en.json


class Manifest(Model):
    id: Slug
    version: Annotated[str, StringConstraints(pattern=r"^\d{1,5}\.\d{1,5}\.\d{1,5}$")]
    api_version: Literal[1]
    permissions: list[Literal["edit-design"]] = []
    exports: list[Contribution] = Field(default=[], max_length=10)
    commands: list[Contribution] = Field(default=[], max_length=10)
    marks: list[Contribution] = Field(default=[], max_length=5)
    views: list[Contribution] = Field(default=[], max_length=5)
    panel: bool = False

    @model_validator(mode="after")
    def commands_need_permission(self):
        if self.commands and "edit-design" not in self.permissions:
            raise ValueError("commands need the edit-design permission")
        return self


class PluginFile(Model):
    manifest: Manifest
    locales: dict[Literal["ja", "en"], dict[str, str]]
    code: str


def invalid() -> ApiError:
    return ApiError(422, "PLUGIN_INVALID")


def _read_files(data: bytes) -> dict[str, str]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = [e for e in archive.infolist() if not e.is_dir()]
            manifest = [e.filename for e in entries if e.filename.split("/")[-1] == FILES[0]]
            if len(manifest) != 1 or manifest[0].count("/") > 1:
                raise invalid()
            folder = manifest[0].removesuffix(FILES[0])
            found = {}
            for name in FILES:
                # Reads at most the limit, whatever size the archive claims.
                with archive.open(folder + name) as file:
                    content = file.read(MAX_FILE + 1)
                if len(content) > MAX_FILE:
                    raise invalid()
                found[name] = content.decode("utf-8-sig")
            return found
    except (zipfile.BadZipFile, KeyError, UnicodeDecodeError, RuntimeError, NotImplementedError,
            EOFError, OSError, ValueError):
        raise invalid() from None


def read_plugin(data: bytes) -> PluginFile:
    files = _read_files(data)
    try:
        manifest = json.loads(files["plugin.json"])
        if isinstance(manifest, dict) and isinstance(manifest.get("apiVersion"), int):
            if manifest["apiVersion"] > API_VERSION:
                raise ApiError(422, "PLUGIN_API_VERSION")
        plugin = PluginFile.model_validate({
            "manifest": manifest,
            "locales": {"ja": json.loads(files["ja.json"]), "en": json.loads(files["en.json"])},
            "code": files["main.js"],
        })
    except (json.JSONDecodeError, ValidationError, RecursionError):
        raise invalid() from None

    ja, en = plugin.locales["ja"], plugin.locales["en"]
    m = plugin.manifest
    contributions = [*m.exports, *m.commands, *m.marks, *m.views]
    needed = {"name", "description", *(c.label for c in contributions)}
    if ja.keys() != en.keys() or not needed <= ja.keys():
        raise invalid()
    if any(not text.strip() for text in (*ja.values(), *en.values())):
        raise invalid()
    return plugin
