import json
import sqlite3
from datetime import datetime, timezone
from typing import Annotated, get_args
from uuid import uuid4

from fastapi import APIRouter, Depends

from ..db import get_db
from ..errors import ApiError
from ..schemas import (
    Design,
    FunctionStatus,
    ImportProject,
    Kind,
    NewProject,
    Project,
    ProjectChange,
    ProjectSummary,
    ProjectWithDesign,
    SaveDesign,
    Status,
)

router = APIRouter(prefix="/api/projects")
Db = Annotated[sqlite3.Connection, Depends(get_db)]


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def find(db: sqlite3.Connection, project_id: str) -> Project:
    row = db.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if row is None:
        raise ApiError(404, "PROJECT_NOT_FOUND")
    return Project(**dict(row))


def read_design(db: sqlite3.Connection, project_id: str) -> Design:
    def rows(sql: str, drop: tuple[str, ...]) -> list[dict]:
        return [
            {k: r[k] for k in r.keys() if k not in drop} for r in db.execute(sql, (project_id,))
        ]

    functions = rows(
        "SELECT f.* FROM functions f JOIN files ON files.id = f.file_id "
        "WHERE files.project_id = ? ORDER BY f.position",
        ("position",),
    )
    for fn in functions:
        for key in ("params", "apis", "checklist", "sequence"):
            fn[key] = json.loads(fn[key])
    hidden = ("position", "project_id")
    return Design(
        files=rows("SELECT * FROM files WHERE project_id = ? ORDER BY position", hidden),
        functions=functions,
        calls=rows("SELECT * FROM calls WHERE project_id = ? ORDER BY position", hidden),
        steps=rows("SELECT * FROM steps WHERE project_id = ? ORDER BY position", hidden),
    )


def write_design(db: sqlite3.Connection, project_id: str, design: Design) -> None:
    # Deleting files cascades to functions and then to calls and steps.
    db.execute("DELETE FROM files WHERE project_id = ?", (project_id,))
    db.executemany(
        "INSERT INTO files (id, project_id, position, name, x, y, width, height) "
        "VALUES (?,?,?,?,?,?,?,?)",
        [
            (str(f.id), project_id, i, f.name, f.x, f.y, f.width, f.height)
            for i, f in enumerate(design.files)
        ],
    )

    def dump(items) -> str:
        return json.dumps([i.model_dump(mode="json") for i in items], ensure_ascii=False)

    db.executemany(
        "INSERT INTO functions (id, file_id, position, name, status, x, y, role, returns, notes, "
        "params, apis, checklist, sequence, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [
            (str(f.id), str(f.file_id), i, f.name, f.status, f.x, f.y, f.role, f.returns, f.notes,
             dump(f.params), dump(f.apis), dump(f.checklist),
             json.dumps(f.sequence.model_dump(mode="json"), ensure_ascii=False), f.updated_at)
            for i, f in enumerate(design.functions)
        ],
    )
    for table, arrows in (("calls", design.calls), ("steps", design.steps)):
        db.executemany(
            f"INSERT INTO {table} (id, project_id, position, source_id, target_id) VALUES (?,?,?,?,?)",
            [
                (str(a.id), project_id, i, str(a.source_id), str(a.target_id))
                for i, a in enumerate(arrows)
            ],
        )


@router.get("")
def list_projects(db: Db) -> list[ProjectSummary]:
    db.execute("BEGIN")  # one snapshot, so projects and counts always match
    counts: dict[str, dict[str, int]] = {}
    for row in db.execute(
        "SELECT files.project_id, f.status, count(*) AS n FROM functions f "
        "JOIN files ON files.id = f.file_id GROUP BY files.project_id, f.status"
    ):
        counts.setdefault(row["project_id"], {})[row["status"]] = row["n"]
    empty = dict.fromkeys(get_args(Status), 0)
    return [
        ProjectSummary(**dict(r), counts=empty | counts.get(r["id"], {}))
        for r in db.execute("SELECT * FROM projects ORDER BY updated_at DESC")
    ]


def insert_project(db: sqlite3.Connection, name: str, kind: Kind) -> Project:
    stamp = now()
    project = Project(
        id=str(uuid4()), name=name, kind=kind, revision=0, created_at=stamp, updated_at=stamp
    )
    db.execute(
        "INSERT INTO projects (id, name, kind, revision, created_at, updated_at) VALUES (?,?,?,?,?,?)",
        (project.id, project.name, project.kind, project.revision, stamp, stamp),
    )
    return project


def with_new_ids(design: Design) -> Design:
    """Lets the same export be imported more than once, next to the original."""
    copy = design.model_copy(deep=True)
    ids = {item.id: uuid4() for item in [*copy.files, *copy.functions]}
    for file in copy.files:
        file.id = ids[file.id]
    for fn in copy.functions:
        fn.id, fn.file_id = ids[fn.id], ids[fn.file_id]
        for item in [*fn.params, *fn.apis, *fn.checklist]:
            item.id = uuid4()
        apis = {api.id: uuid4() for api in fn.sequence.apis}
        for api in fn.sequence.apis:
            api.id = apis[api.id]
        for step in fn.sequence.steps:
            step.id = uuid4()
            step.source_id, step.target_id = apis[step.source_id], apis[step.target_id]
    for arrow in [*copy.calls, *copy.steps]:
        arrow.id = uuid4()
        arrow.source_id, arrow.target_id = ids[arrow.source_id], ids[arrow.target_id]
    return copy


@router.post("", status_code=201)
def create_project(body: NewProject, db: Db) -> Project:
    return insert_project(db, body.name, body.kind)


@router.post("/import", status_code=201)
def import_project(body: ImportProject, db: Db) -> ProjectWithDesign:
    db.execute("BEGIN IMMEDIATE")
    project = insert_project(db, body.name, body.kind)
    write_design(db, project.id, with_new_ids(body.design))
    design = read_design(db, project.id)
    db.execute("COMMIT")
    return ProjectWithDesign(project=project, design=design)


@router.post("/check-design")
def check_design(body: Design) -> Design:
    """Validates a design made by a plugin before the app shows it."""
    return body


@router.get("/{project_id}")
def get_project(project_id: str, db: Db) -> ProjectWithDesign:
    db.execute("BEGIN")  # one snapshot, so revision and design always match
    return ProjectWithDesign(project=find(db, project_id), design=read_design(db, project_id))


@router.get("/{project_id}/info")
def get_project_info(project_id: str, db: Db) -> Project:
    """Small enough to ask for often, to notice a new revision."""
    return find(db, project_id)


@router.patch("/{project_id}/functions/{function_id}")
def set_function_status(project_id: str, function_id: str, body: FunctionStatus, db: Db) -> Project:
    """Changes one status without sending the design. Used by editor extensions."""
    db.execute("BEGIN IMMEDIATE")
    find(db, project_id)
    row = db.execute(
        "SELECT f.status FROM functions f JOIN files ON files.id = f.file_id "
        "WHERE f.id = ? AND files.project_id = ?",
        (function_id, project_id),
    ).fetchone()
    if row is None:
        raise ApiError(404, "FUNCTION_NOT_FOUND")
    if row["status"] != body.status:
        stamp = now()
        db.execute(
            "UPDATE functions SET status = ?, updated_at = ? WHERE id = ?",
            (body.status, stamp, function_id),
        )
        db.execute(
            "UPDATE projects SET revision = revision + 1, updated_at = ? WHERE id = ?",
            (stamp, project_id),
        )
    saved = find(db, project_id)
    db.execute("COMMIT")
    return saved


@router.patch("/{project_id}")
def change_project(project_id: str, body: ProjectChange, db: Db) -> Project:
    db.execute(
        "UPDATE projects SET name = ?, kind = coalesce(?, kind), updated_at = ? WHERE id = ?",
        (body.name, body.kind, now(), project_id),
    )
    return find(db, project_id)


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, db: Db) -> None:
    if db.execute("DELETE FROM projects WHERE id = ?", (project_id,)).rowcount == 0:
        raise ApiError(404, "PROJECT_NOT_FOUND")


@router.put("/{project_id}/design")
def save_design(project_id: str, body: SaveDesign, db: Db) -> Project:
    db.execute("BEGIN IMMEDIATE")
    if find(db, project_id).revision != body.revision:
        raise ApiError(409, "REVISION_CONFLICT")
    try:
        write_design(db, project_id, body.design)
    except sqlite3.IntegrityError:
        # An id that already belongs to another project.
        raise ApiError(422, "VALIDATION_FAILED") from None
    db.execute(
        "UPDATE projects SET revision = revision + 1, updated_at = ? WHERE id = ?",
        (now(), project_id),
    )
    saved = find(db, project_id)
    db.execute("COMMIT")
    return saved
