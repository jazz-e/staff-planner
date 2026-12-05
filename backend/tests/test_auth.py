import asyncio
import importlib
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def app_client(tmp_path, monkeypatch):
    monkeypatch.setenv("MONGO_URL", "")
    monkeypatch.setenv("STAFF_PLANNER_DATA_DIR", str(tmp_path))
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1]))
    sys.modules.pop("server", None)
    server = importlib.import_module("server")
    with TestClient(server.app) as client:
        yield client, tmp_path
    sys.modules.pop("server", None)


def test_setup_login_and_authorization(app_client):
    client, data_dir = app_client
    profiles = client.get("/api/auth/profiles").json()
    assert profiles["setup_required"] is True
    admin = next(p for p in profiles["profiles"] if p["role"] == "admin")
    staff = next(p for p in profiles["profiles"] if p["role"] == "staff")
    assert client.get("/api/people", headers={"X-Person-Id": admin["id"]}).status_code == 401
    assert client.get("/api/sites").status_code == 401
    assert client.get("/api/settings").status_code == 401
    assert client.post("/api/auth/setup", json={"person_id": staff["id"], "password": "valid-password"}).status_code == 400
    setup = client.post("/api/auth/setup", json={"person_id": admin["id"], "password": "admin-password"})
    assert setup.status_code == 200
    admin_headers = {"Authorization": f"Bearer {setup.json()['token']}"}
    assert client.post("/api/auth/setup", json={"person_id": admin["id"], "password": "another-password"}).status_code == 409
    assert client.post("/api/auth/login", json={"person_id": admin["id"], "password": "wrong-password"}).status_code == 401
    assert client.post("/api/auth/login", json={"person_id": staff["id"], "password": "staff-password"}).status_code == 401
    people = client.get("/api/people", headers=admin_headers)
    assert people.status_code == 200
    assert "password_hash" not in people.text
    assert client.put(f"/api/people/{staff['id']}/password", headers=admin_headers, json={"password": "staff-password"}).status_code == 200
    login = client.post("/api/auth/login", json={"person_id": staff["id"], "password": "staff-password"})
    staff_headers = {"Authorization": f"Bearer {login.json()['token']}"}
    assert client.put(f"/api/people/{admin['id']}/password", headers=staff_headers, json={"password": "another-password"}).status_code == 403
    assert client.put(f"/api/people/{staff['id']}/password", headers=admin_headers, json={"password": "new-staff-password"}).status_code == 200
    assert client.get("/api/auth/me", headers=staff_headers).status_code == 401
    assert client.post("/api/auth/login", json={"person_id": staff["id"], "password": "staff-password"}).status_code == 401
    assert client.post("/api/auth/login", json={"person_id": staff["id"], "password": "new-staff-password"}).status_code == 200
    assert client.post("/api/auth/logout", headers=admin_headers).status_code == 200
    assert client.get("/api/auth/me", headers=admin_headers).status_code == 401
    stored = (data_dir / "staff_planner.json").read_text(encoding="utf-8")
    json.loads(stored)
    assert "admin-password" not in stored
    assert "new-staff-password" not in stored
    assert setup.json()["token"] not in stored


def test_recovery_command_and_persistence(tmp_path, monkeypatch):
    monkeypatch.setenv("MONGO_URL", "")
    monkeypatch.setenv("STAFF_PLANNER_DATA_DIR", str(tmp_path))
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.syspath_prepend(str(backend_dir))
    sys.modules.pop("server", None)
    server = importlib.import_module("server")
    with TestClient(server.app) as client:
        profiles = client.get("/api/auth/profiles").json()["profiles"]
        admin = next(p for p in profiles if p["role"] == "admin")
        response = client.post("/api/auth/setup", json={"person_id": admin["id"], "password": "original-password"})
        old_token = response.json()["token"]

    sys.modules.pop("server", None)
    monkeypatch.setattr("sys.argv", ["reset_admin_password.py", "--data-dir", str(tmp_path)])
    monkeypatch.setattr("builtins.input", lambda _: admin["id"])
    monkeypatch.setattr("getpass.getpass", lambda _: "recovered-password")
    recovery = importlib.import_module("reset_admin_password")
    asyncio.run(recovery.reset())
    sys.modules.pop("server", None)
    server = importlib.import_module("server")
    with TestClient(server.app) as client:
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401
        assert client.post("/api/auth/login", json={"person_id": admin["id"], "password": "original-password"}).status_code == 401
        assert client.post("/api/auth/login", json={"person_id": admin["id"], "password": "recovered-password"}).status_code == 200
        assert client.get("/api/auth/profiles").json()["setup_required"] is False
    sys.modules.pop("server", None)


def test_login_rate_limit(app_client):
    client, _ = app_client
    for _ in range(20):
        response = client.post("/api/auth/login", json={"person_id": "missing", "password": "valid-password"})
        assert response.status_code == 401
    response = client.post("/api/auth/login", json={"person_id": "missing", "password": "valid-password"})
    assert response.status_code == 429
