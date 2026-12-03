import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.repositories.drafts import DraftNotFound
from app.repositories.photos import MAX_BYTES, Photo, TooManyPhotos, sniff_image_type

DRAFT = "6028b7e6-38fd-4067-9391-0f9f1b86f69d"
TOKEN = "t" * 43
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 100


class FakeDrafts:
    def get(self, draft_id, token):
        if token != TOKEN:
            raise DraftNotFound


class FakePhotos:
    def __init__(self, full=False):
        self.full = full
        self.added = []

    def add(self, design_id, data, content_type):
        if self.full:
            raise TooManyPhotos
        self.added.append((design_id, len(data), content_type))
        return Photo(id="p1", url="https://signed.example/p1")

    def list(self, design_id):
        return [Photo(id="p1", url="https://signed.example/p1")]


def client(photos=None):
    app = create_app(Settings(environment="test"), draft_store=FakeDrafts(), photo_store=photos or FakePhotos())
    return TestClient(app)


def upload(c, body, token=TOKEN, content_type="image/jpeg"):
    return c.post(f"/api/drafts/{DRAFT}/photos", content=body,
                  headers={"X-Draft-Token": token, "Content-Type": content_type})


@pytest.mark.parametrize("data,expected", [(JPEG, "image/jpeg"), (PNG, "image/png"), (WEBP, "image/webp"),
                                           (b"<svg onload=alert(1)>", None), (b"GIF89a", None), (b"", None)])
def test_the_type_comes_from_the_file_bytes(data, expected):
    assert sniff_image_type(data) == expected


def test_a_photo_is_stored_with_the_sniffed_type_not_the_claimed_one():
    photos = FakePhotos()
    response = upload(client(photos), PNG, content_type="image/jpeg")
    assert response.status_code == 200 and response.json()["data"]["url"].startswith("https://signed.example/")
    assert photos.added == [(DRAFT, len(PNG), "image/png")]


@pytest.mark.parametrize("body,token,status", [
    (JPEG, "w" * 43, 404),                    # someone else's draft
    (b"%PDF-1.7 not an image", TOKEN, 415),   # not an image
    (b"<svg></svg>", TOKEN, 415),             # SVG can carry script: refused
    (b"\xff\xd8\xff" + b"0" * MAX_BYTES, TOKEN, 413),  # over 10 MB
])
def test_bad_uploads_are_refused(body, token, status):
    photos = FakePhotos()
    assert upload(client(photos), body, token=token).status_code == status
    assert photos.added == []


def test_a_sixth_photo_is_refused():
    assert upload(client(FakePhotos(full=True)), JPEG).status_code == 409


def test_the_owner_can_list_photos_and_others_cannot():
    c = client()
    assert c.get(f"/api/drafts/{DRAFT}/photos", headers={"X-Draft-Token": TOKEN}).json()["data"][0]["id"] == "p1"
    assert c.get(f"/api/drafts/{DRAFT}/photos", headers={"X-Draft-Token": "w" * 43}).status_code == 404


def test_without_storage_configured_upload_answers_503():
    app = create_app(Settings(environment="test"), draft_store=FakeDrafts())
    assert upload(TestClient(app), JPEG).status_code == 503
