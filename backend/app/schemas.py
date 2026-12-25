from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Text = Annotated[str, StringConstraints(max_length=20000)]
Coord = Annotated[float, Field(ge=-1e7, le=1e7, allow_inf_nan=False)]
Size = Annotated[float, Field(gt=0, le=1e7, allow_inf_nan=False)]
Status = Literal["todo", "in_progress", "done", "on_hold"]
# Whether functions also hold the order in which they call Win32 APIs.
Kind = Literal["functions", "win32"]


def _real_date(value: str) -> str:
    datetime.fromisoformat(value)
    return value


# Kept as text so that a design reads back exactly as it was saved.
Timestamp = Annotated[
    str,
    StringConstraints(pattern=r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?Z$"),
    AfterValidator(_real_date),
]


class Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class ProjectName(Model):
    name: Name


class NewProject(ProjectName):
    kind: Kind = "functions"


class ProjectChange(ProjectName):
    kind: Kind | None = None  # left as it is


class Project(Model):
    id: str
    name: str
    kind: Kind
    revision: int
    created_at: str
    updated_at: str


class ProjectSummary(Project):
    counts: dict[Status, int]


class FileItem(Model):
    id: UUID
    name: Name
    x: Coord
    y: Coord
    width: Size
    height: Size


class Param(Model):
    id: UUID
    name: Text = ""
    type: Text = ""
    description: Text = ""


class ApiItem(Model):
    id: UUID
    name: Text = ""
    version: Text = ""


class CheckItem(Model):
    id: UUID
    text: Text = ""
    done: bool = False


class Call(Model):
    id: UUID
    source_id: UUID
    target_id: UUID


class ApiCall(Model):
    id: UUID
    name: Name
    x: Coord
    y: Coord


class Sequence(Model):
    """The Win32 APIs a function calls, and which one follows which."""

    apis: list[ApiCall] = []
    steps: list[Call] = []

    @model_validator(mode="after")
    def references_resolve(self):
        apis = {a.id for a in self.apis}
        if (
            len(apis) != len(self.apis)
            or len({s.id for s in self.steps}) != len(self.steps)
            or len({(s.source_id, s.target_id) for s in self.steps}) != len(self.steps)
            or any(
                s.source_id == s.target_id or not {s.source_id, s.target_id} <= apis
                for s in self.steps
            )
        ):
            raise ValueError("inconsistent sequence")
        return self


class FunctionItem(Model):
    id: UUID
    file_id: UUID
    name: Name
    status: Status
    x: Coord
    y: Coord
    role: Text = ""
    returns: Text = ""
    notes: Text = ""
    params: list[Param] = []
    apis: list[ApiItem] = []
    checklist: list[CheckItem] = []
    sequence: Sequence = Sequence()
    updated_at: Timestamp


class Design(Model):
    files: list[FileItem]
    functions: list[FunctionItem]
    calls: list[Call]
    # What runs next inside one file. Designs saved before this existed have none.
    steps: list[Call] = []

    @model_validator(mode="after")
    def references_resolve(self):
        files = {f.id for f in self.files}
        functions = {f.id for f in self.functions}
        home = {f.id: f.file_id for f in self.functions}
        pairs = {(c.source_id, c.target_id) for c in self.calls}
        if (
            len(files) != len(self.files)
            or len(functions) != len(self.functions)
            or len({c.id for c in self.calls}) != len(self.calls)
            or len(pairs) != len(self.calls)
            or any(f.file_id not in files for f in self.functions)
            or any(s not in functions or t not in functions for s, t in pairs)
            or len({s.id for s in self.steps}) != len(self.steps)
            or len({(s.source_id, s.target_id) for s in self.steps}) != len(self.steps)
            or any(not self._is_step(s, home) for s in self.steps)
        ):
            raise ValueError("inconsistent design")
        return self

    @staticmethod
    def _is_step(step: Call, home: dict[UUID, UUID]) -> bool:
        """Joins two different functions of the same file."""
        a, b = step.source_id, step.target_id
        return a != b and a in home and home[a] == home.get(b)


class SaveDesign(Model):
    revision: int
    design: Design


class FunctionStatus(Model):
    status: Status


class ImportProject(NewProject):
    design: Design


class ProjectWithDesign(Model):
    project: Project
    design: Design
