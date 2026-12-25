from uuid import uuid4


def uid():
    return str(uuid4())


def make_design():
    file, a, b = uid(), uid(), uid()

    def fn(id, name, status):
        open_id, close_id = uid(), uid()
        return {
            "id": id, "fileId": file, "name": name, "status": status, "x": 12, "y": 44,
            "role": "役割", "returns": "bool", "notes": "",
            "params": [{"id": uid(), "name": "token", "type": "str", "description": ""}],
            "apis": [{"id": uid(), "name": "jwt.decode", "version": "2.10.1"}],
            "checklist": [{"id": uid(), "text": "test", "done": True}],
            "sequence": {
                "apis": [{"id": open_id, "name": "CreateFileW", "x": 28, "y": 48},
                         {"id": close_id, "name": "CloseHandle", "x": 28, "y": 116}],
                "steps": [{"id": uid(), "sourceId": open_id, "targetId": close_id}],
            },
            "updatedAt": "2026-01-01T00:00:00.000Z",
        }

    return {
        "files": [{"id": file, "name": "auth.py", "x": 0, "y": -8, "width": 232, "height": 120}],
        "functions": [fn(a, "login", "todo"), fn(b, "検証", "on_hold")],
        "calls": [{"id": uid(), "sourceId": a, "targetId": b},
                  {"id": uid(), "sourceId": b, "targetId": b}],
        "steps": [{"id": uid(), "sourceId": a, "targetId": b}],
    }


def create(client, name="P"):
    return client.post("/api/projects", json={"name": name}).json()


def save(client, project, design, revision=0):
    return client.put(
        f"/api/projects/{project['id']}/design", json={"revision": revision, "design": design}
    )


def code(response):
    return response.json()["error"]["code"]


def test_project_lifecycle(client):
    p = create(client, "  設計  ")
    assert p["name"] == "設計"
    assert client.patch(f"/api/projects/{p['id']}", json={"name": "B"}).json()["name"] == "B"
    assert [x["id"] for x in client.get("/api/projects").json()] == [p["id"]]
    assert client.delete(f"/api/projects/{p['id']}").status_code == 204
    r = client.get(f"/api/projects/{p['id']}")
    assert r.status_code == 404 and code(r) == "PROJECT_NOT_FOUND"


def test_design_round_trip_and_resave(client):
    p, design = create(client), make_design()
    assert save(client, p, design).json()["revision"] == 1
    assert client.get(f"/api/projects/{p['id']}").json()["design"] == design
    assert save(client, p, design, 1).json()["revision"] == 2


def test_stale_revision_is_rejected_and_keeps_data(client):
    p, design = create(client), make_design()
    save(client, p, design)
    r = save(client, p, {"files": [], "functions": [], "calls": []}, 0)
    assert r.status_code == 409 and code(r) == "REVISION_CONFLICT"
    assert client.get(f"/api/projects/{p['id']}").json()["design"] == design


def test_invalid_designs_are_rejected(client):
    p = create(client)
    bad_status, dangling, twice = make_design(), make_design(), make_design()
    bad_status["functions"][0]["status"] = "完了"
    dangling["calls"][0]["targetId"] = uid()
    twice["calls"].append({**twice["calls"][0], "id": uid()})
    for design in (bad_status, dangling, twice):
        r = save(client, p, design)
        assert r.status_code == 422 and code(r) == "VALIDATION_FAILED"


def test_steps_join_two_functions_of_one_file(client):
    p = create(client)
    twice, itself, elsewhere, dangling = (make_design() for _ in range(4))
    twice["steps"].append({**twice["steps"][0], "id": uid()})
    itself["steps"][0]["targetId"] = itself["steps"][0]["sourceId"]
    dangling["steps"][0]["targetId"] = uid()
    elsewhere["files"].append({**elsewhere["files"][0], "id": uid()})
    elsewhere["functions"][1]["fileId"] = elsewhere["files"][1]["id"]
    for design in (twice, itself, elsewhere, dangling):
        assert save(client, p, design).status_code == 422
    design = make_design()
    del design["steps"]  # saved before steps existed
    assert save(client, p, design).status_code == 200
    assert client.get(f"/api/projects/{p['id']}").json()["design"]["steps"] == []


def test_ids_of_another_project_cannot_be_taken(client):
    a, b, design = create(client, "A"), create(client, "B"), make_design()
    save(client, a, design)
    assert code(save(client, b, design)) == "VALIDATION_FAILED"
    assert client.get(f"/api/projects/{a['id']}").json()["design"] == design


def test_foreign_host_is_rejected(client):
    assert client.get("/api/projects", headers={"host": "evil.example"}).status_code == 400


def test_import_copies_the_design_with_new_ids(client):
    design = make_design()
    first = client.post("/api/projects/import", json={"name": "A", "design": design})
    second = client.post("/api/projects/import", json={"name": "A", "design": design})
    assert first.status_code == second.status_code == 201
    a, b = first.json(), second.json()
    assert a["project"]["id"] != b["project"]["id"]
    assert a["design"]["files"][0]["id"] != b["design"]["files"][0]["id"]
    got = a["design"]
    names = {f["id"]: f["name"] for f in got["functions"]}
    assert [(names[c["sourceId"]], names[c["targetId"]]) for c in got["calls"]] == [
        ("login", "検証"), ("検証", "検証")]
    assert [(names[s["sourceId"]], names[s["targetId"]]) for s in got["steps"]] == [("login", "検証")]
    assert [f["status"] for f in got["functions"]] == ["todo", "on_hold"]
    assert client.get(f"/api/projects/{a['project']['id']}").json()["design"] == got


def test_broken_imports_leave_nothing_behind(client):
    bad_date, bad_size, dangling, extra = (make_design() for _ in range(4))
    bad_date["functions"][0]["updatedAt"] = "2026-13-45T00:00:00Z"
    bad_size["files"][0]["width"] = 1e300
    dangling["functions"][0]["fileId"] = uid()
    extra["surprise"] = 1
    for design in (bad_date, bad_size, dangling, extra, {}, []):
        r = client.post("/api/projects/import", json={"name": "A", "design": design})
        assert r.status_code == 422 and code(r) == "VALIDATION_FAILED"
    assert client.get("/api/projects").json() == []


def test_list_counts_functions_by_status_per_project(client):
    full, empty = create(client, "Full"), create(client, "Empty")
    save(client, full, make_design())
    counts = {p["name"]: p["counts"] for p in client.get("/api/projects").json()}
    assert counts["Full"] == {"todo": 1, "in_progress": 0, "done": 0, "on_hold": 1}
    assert set(counts["Empty"].values()) == {0}


def test_one_status_can_be_set_without_the_design(client):
    project = client.post("/api/projects", json={"name": "P"}).json()
    other = client.post("/api/projects", json={"name": "Q"}).json()
    base = f"/api/projects/{project['id']}"
    file_id, fn_id = "0" * 31 + "a", "0" * 31 + "b"
    file_id, fn_id = (f"{i[:8]}-{i[8:12]}-4000-8000-{i[20:]}" for i in (file_id, fn_id))
    design = {
        "files": [{"id": file_id, "name": "a.py", "x": 0, "y": 0, "width": 9, "height": 9}],
        "functions": [{"id": fn_id, "fileId": file_id, "name": "f", "status": "todo", "x": 0, "y": 0,
                       "role": "keep", "updatedAt": "2026-01-01T00:00:00Z"}],
        "calls": [],
    }
    assert client.put(f"{base}/design", json={"revision": 0, "design": design}).status_code == 200

    set_status = lambda b, value: client.patch(f"{b}/functions/{fn_id}", json={"status": value})
    assert set_status(base, "done").json()["revision"] == 2
    assert set_status(base, "done").json()["revision"] == 2  # nothing changed
    assert client.get(f"{base}/info").json()["revision"] == 2
    fn = client.get(base).json()["design"]["functions"][0]
    assert (fn["status"], fn["role"]) == ("done", "keep")
    assert fn["updatedAt"] != "2026-01-01T00:00:00Z"

    assert set_status(base, "finished").status_code == 422
    r = set_status(f"/api/projects/{other['id']}", "todo")
    assert (r.status_code, r.json()["error"]["code"]) == (404, "FUNCTION_NOT_FOUND")
    stale = client.put(f"{base}/design", json={"revision": 1, "design": design})
    assert stale.json()["error"]["code"] == "REVISION_CONFLICT"


def test_kind_is_chosen_at_creation_and_kept_by_import(client):
    assert create(client)["kind"] == "functions"
    made = client.post("/api/projects", json={"name": "W", "kind": "win32"}).json()
    assert made["kind"] == client.get(f"/api/projects/{made['id']}/info").json()["kind"] == "win32"
    assert client.post("/api/projects", json={"name": "W", "kind": "other"}).status_code == 422
    change = lambda body: client.patch(f"/api/projects/{made['id']}", json=body).json()["kind"]
    assert change({"name": "X"}) == "win32"  # only renamed
    assert change({"name": "X", "kind": "functions"}) == "functions"
    body = {"name": "A", "design": make_design()}
    imported = lambda b: client.post("/api/projects/import", json=b).json()["project"]["kind"]
    assert imported(body) == "functions"  # exported before kinds existed
    assert imported({**body, "kind": "win32"}) == "win32"


def test_api_order_stays_inside_its_function(client):
    p = create(client)
    twice, itself, dangling, elsewhere, same_id = (make_design() for _ in range(5))
    of = lambda design, i=0: design["functions"][i]["sequence"]
    of(twice)["steps"].append({**of(twice)["steps"][0], "id": uid()})
    of(itself)["steps"][0]["targetId"] = of(itself)["steps"][0]["sourceId"]
    of(dangling)["steps"][0]["targetId"] = uid()
    of(elsewhere)["steps"][0]["targetId"] = of(elsewhere, 1)["apis"][0]["id"]
    of(same_id)["apis"].append(of(same_id)["apis"][0])
    for design in (twice, itself, dangling, elsewhere, same_id):
        assert save(client, p, design).status_code == 422
    design = make_design()
    del design["functions"][0]["sequence"]  # saved before it existed
    assert save(client, p, design).status_code == 200
    got = client.get(f"/api/projects/{p['id']}").json()["design"]
    assert of(got) == {"apis": [], "steps": []}


def test_import_gives_the_api_order_new_ids(client):
    design = make_design()
    got = client.post("/api/projects/import", json={"name": "A", "design": design}).json()["design"]
    old, new = design["functions"][0]["sequence"], got["functions"][0]["sequence"]
    assert [a["name"] for a in new["apis"]] == ["CreateFileW", "CloseHandle"]
    assert not {a["id"] for a in old["apis"]} & {a["id"] for a in new["apis"]}
    assert [new["steps"][0][k] for k in ("sourceId", "targetId")] == [a["id"] for a in new["apis"]]


def test_a_database_from_before_kinds_keeps_everything(client):
    from app.db import connect, init_db

    p, design = create(client), make_design()
    save(client, p, design)
    db = connect()
    db.execute("ALTER TABLE projects DROP COLUMN kind")
    db.execute("ALTER TABLE functions DROP COLUMN sequence")
    db.close()
    init_db()
    init_db()  # the next start changes nothing
    got = client.get(f"/api/projects/{p['id']}").json()
    assert got["project"]["kind"] == "functions"
    for fn in design["functions"]:
        fn["sequence"] = {"apis": [], "steps": []}
    assert got["design"] == design
