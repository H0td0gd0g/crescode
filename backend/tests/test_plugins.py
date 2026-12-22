import io
import json
import zipfile

import pytest

MANIFEST = {
    "id": "demo", "version": "1.0.0", "apiVersion": 1,
    "exports": [{"id": "txt", "label": "txt"}],
}
WORDS = {"name": "Demo", "description": "Does it", "txt": "Text"}


def pack(folder="", manifest=MANIFEST, ja=WORDS, en=WORDS, code="1", drop=()):
    files = {
        "plugin.json": json.dumps(manifest), "main.js": code,
        "ja.json": json.dumps(ja), "en.json": json.dumps(en),
    }
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, text in files.items():
            if name not in drop:
                z.writestr(folder + name, text)
    return out.getvalue()


def error(response):
    return response.status_code, response.json()["error"]["code"]


def test_install_update_disable_and_remove(client):
    assert client.post("/api/plugins/inspect", content=pack()).json()["manifest"]["id"] == "demo"
    assert client.get("/api/plugins").json() == []
    assert client.post("/api/plugins", content=pack("demo-main/")).status_code == 201
    assert client.patch("/api/plugins/demo", json={"enabled": False}).json()["enabled"] is False
    newer = pack(manifest={**MANIFEST, "version": "1.1.0"})
    updated = client.post("/api/plugins", content=newer).json()
    assert updated["manifest"]["version"] == "1.1.0" and updated["enabled"] is True
    assert len(client.get("/api/plugins").json()) == 1
    assert client.delete("/api/plugins/demo").status_code == 204
    assert error(client.delete("/api/plugins/demo")) == (404, "PLUGIN_NOT_FOUND")


@pytest.mark.parametrize("data", [
    b"", b"not a zip", pack(drop=("main.js",)), pack("a/b/"),
    pack(manifest={**MANIFEST, "id": "../x"}),
    pack(manifest={**MANIFEST, "permissions": ["network"]}),
    pack(manifest={**MANIFEST, "commands": [{"id": "c", "label": "txt"}]}),
    pack(manifest=[]), pack(ja={**WORDS, "more": "x"}), pack(en={**WORDS, "txt": " "}),
    pack(ja={"name": "x"}, en={"name": "x"}),
    pack(code="x" * 1_000_001), b"x" * 2_000_001,
])
def test_broken_plugins_are_refused(client, data):
    assert error(client.post("/api/plugins", content=data)) == (422, "PLUGIN_INVALID")
    assert client.get("/api/plugins").json() == []


def test_plugins_for_a_newer_app_say_so(client):
    data = pack(manifest={**MANIFEST, "apiVersion": 2})
    assert error(client.post("/api/plugins", content=data)) == (422, "PLUGIN_API_VERSION")


def test_writes_from_other_sites_are_refused(client):
    for origin in ("https://evil.example", "http://localhost:9999", "null"):
        r = client.post("/api/plugins", content=pack(), headers={"origin": origin})
        assert r.status_code == 403
    assert client.get("/api/plugins").json() == []
    same = client.post("/api/plugins", content=pack(), headers={"origin": "http://localhost"})
    assert same.status_code == 201


def test_values_belong_to_one_project_and_outlive_the_plugin(client):
    a, b = (client.post("/api/projects", json={"name": n}).json()["id"] for n in "ab")
    put = lambda project, key, value, plugin="demo": client.put(
        f"/api/plugins/{plugin}/values/{project}", json={"key": key, "value": value}
    )
    get = lambda project: client.get(f"/api/plugins/demo/values/{project}").json()
    assert error(put(a, "k", "1")) == (404, "PLUGIN_NOT_FOUND")
    client.post("/api/plugins", content=pack(manifest={**MANIFEST, "views": [{"id": "v", "label": "txt"}]}))
    assert error(put("nope", "k", "1")) == (404, "PROJECT_NOT_FOUND")
    for key, value in (("k", "1"), ("k", "2"), ("__proto__", "x"), ("gone", "y"), ("gone", "")):
        assert put(a, key, value).status_code == 204
    assert get(a) == {"k": "2", "__proto__": "x"} and get(b) == {}
    assert error(put(a, "", "1")) == (422, "VALIDATION_FAILED")
    client.delete("/api/plugins/demo")
    client.post("/api/plugins", content=pack())
    assert get(a)["k"] == "2"
    client.delete(f"/api/projects/{a}")
    assert error(client.get(f"/api/plugins/demo/values/{a}")) == (404, "PROJECT_NOT_FOUND")


def test_a_view_needs_its_label(client):
    data = pack(manifest={**MANIFEST, "views": [{"id": "v", "label": "missing"}]})
    assert error(client.post("/api/plugins", content=data)) == (422, "PLUGIN_INVALID")
