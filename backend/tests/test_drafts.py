import os
from contextlib import contextmanager

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.domain.design_factory import build_design
from app.main import create_app
from app.repositories.drafts import DraftStore, hash_token
from app.schemas.design import Dimensions

SETTINGS = Settings(environment="test")
TOKEN = "t" * 43


def new_design():
    return build_design("hinged", Dimensions(width=2400, height=2400, depth=600)).model_dump(mode="json")


def contact(draft_id, **overrides):
    return {"draft_id": draft_id, "customer_name": "Dana Levi", "phone": "050-123 4567",
            "email": "dana@example.com", "customer_notes": "  ", "idempotency_key": "k" * 32, **overrides}


class UnusedStore:
    """For requests that must be rejected before the database is touched."""

    def __getattr__(self, name):
        raise AssertionError(f"store.{name} must not be called")


# ------------------------------------------------------------------ without a database

def test_without_a_database_drafts_and_requests_answer_503():
    client = TestClient(create_app(SETTINGS))
    assert client.post("/api/drafts", json={"design": new_design()}).status_code == 503
    response = client.post("/api/requests", json=contact("00000000-0000-0000-0000-000000000000"),
                           headers={"X-Draft-Token": TOKEN})
    assert response.status_code == 503
    assert response.json()["success"] is False


@pytest.mark.parametrize("overrides", [{"phone": "abc"}, {"phone": "123"}, {"email": "not-an-email"},
                                       {"customer_name": "   "}, {"idempotency_key": "short"}])
def test_invalid_contact_details_are_rejected_before_the_database(overrides):
    client = TestClient(create_app(SETTINGS, draft_store=UnusedStore()))
    response = client.post("/api/requests", json=contact("00000000-0000-0000-0000-000000000000", **overrides),
                           headers={"X-Draft-Token": TOKEN})
    assert response.status_code == 422


def test_requests_without_a_token_are_rejected():
    client = TestClient(create_app(SETTINGS, draft_store=UnusedStore()))
    assert client.get("/api/drafts/00000000-0000-0000-0000-000000000000").status_code == 422


def test_saving_a_design_under_another_draft_id_is_rejected():
    client = TestClient(create_app(SETTINGS, draft_store=UnusedStore()))
    response = client.put("/api/drafts/00000000-0000-0000-0000-000000000000",
                          json={"design": new_design(), "revision": 1}, headers={"X-Draft-Token": TOKEN})
    assert response.status_code == 400


def test_the_database_keeps_only_a_hash_of_the_token():
    assert hash_token(TOKEN) != TOKEN and len(hash_token(TOKEN)) == 64


# ------------------------------------------------------------------ against Supabase (opt-in)

DATABASE_URL = os.environ.get("TEST_DATABASE_URL")
needs_db = pytest.mark.skipif(not DATABASE_URL, reason="set TEST_DATABASE_URL to run database tests")


@pytest.fixture
def db():
    """One connection inside a transaction that is rolled back, so tests leave nothing behind."""
    with psycopg.connect(DATABASE_URL) as conn:
        @contextmanager
        def connect():
            yield conn
        yield conn, TestClient(create_app(SETTINGS, draft_store=DraftStore(connect)))
        conn.rollback()


def create(client):
    data = client.post("/api/drafts", json={"design": new_design()}).json()["data"]
    return data["draft_id"], {"X-Draft-Token": data["token"]}


@needs_db
def test_a_draft_is_readable_only_with_its_token(db):
    _, client = db
    draft_id, auth = create(client)

    got = client.get(f"/api/drafts/{draft_id}", headers=auth).json()["data"]
    assert got["revision"] == 1 and got["design"]["design_id"] == draft_id
    assert client.get(f"/api/drafts/{draft_id}", headers={"X-Draft-Token": TOKEN}).status_code == 404


@needs_db
def test_saving_on_a_stale_revision_is_a_conflict(db):
    _, client = db
    draft_id, auth = create(client)
    design = new_design() | {"design_id": draft_id}

    assert client.put(f"/api/drafts/{draft_id}", json={"design": design, "revision": 1}, headers=auth).json()["data"] == {"revision": 2}
    assert client.put(f"/api/drafts/{draft_id}", json={"design": design, "revision": 1}, headers=auth).status_code == 409


@needs_db
def test_submission_freezes_the_draft_and_is_idempotent(db):
    conn, client = db
    draft_id, auth = create(client)

    first = client.post("/api/requests", json=contact(draft_id), headers=auth)
    reference = first.json()["data"]["reference"]
    assert first.status_code == 200 and reference.startswith("QR-")
    # A retry after success (lost response) returns the same request instead of failing.
    assert client.post("/api/requests", json=contact(draft_id), headers=auth).json()["data"]["reference"] == reference
    # The draft is gone; only the immutable version remains.
    assert client.get(f"/api/drafts/{draft_id}", headers=auth).status_code == 404
    state, token_hash, revision, phone, notes = conn.execute(
        """select d.state, d.session_token_hash, v.revision, r.phone, r.customer_notes
           from public.designs d join public.design_versions v on v.id = d.current_version_id
           join public.quotation_requests r on r.design_id = d.id where d.id = %s""", (draft_id,)).fetchone()
    assert (state, token_hash, revision, phone, notes) == ("submitted", None, 1, "0501234567", None)


@needs_db
def test_a_submitted_draft_cannot_be_submitted_again_with_a_new_key(db):
    _, client = db
    draft_id, auth = create(client)
    client.post("/api/requests", json=contact(draft_id), headers=auth)

    again = client.post("/api/requests", json=contact(draft_id, idempotency_key="z" * 32), headers=auth)
    assert again.status_code == 404
