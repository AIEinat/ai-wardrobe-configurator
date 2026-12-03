"""Customer photos: files in the private Supabase Storage bucket, rows in public.design_photos.

The browser never talks to Storage. The backend uploads with the server-only secret key and
hands out short-lived signed URLs, only to the holder of the draft's token.
"""

from dataclasses import dataclass
from uuid import uuid4

import httpx

from app.repositories.drafts import Connect

BUCKET = "design-photos"
MAX_BYTES = 10 * 1024 * 1024
MAX_PHOTOS_PER_DESIGN = 5
SIGNED_URL_SECONDS = 3600


class TooManyPhotos(Exception):
    pass


class StorageError(Exception):
    pass


@dataclass(frozen=True)
class Photo:
    id: str
    url: str


def sniff_image_type(data: bytes) -> str | None:
    """The real type from the file's first bytes; the client's Content-Type is not trusted."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


class PhotoStore:
    def __init__(self, connect: Connect, http: httpx.Client, supabase_url: str, secret_key: str):
        self._connect = connect
        self._http = http
        self._base = f"{supabase_url.rstrip('/')}/storage/v1"
        self._headers = {"apikey": secret_key, "Authorization": f"Bearer {secret_key}"}

    def _call(self, method: str, path: str, **kwargs) -> httpx.Response:
        try:
            response = self._http.request(method, f"{self._base}/{path}", timeout=30,
                                          headers=self._headers | kwargs.pop("headers", {}), **kwargs)
        except httpx.HTTPError as error:
            raise StorageError from error
        if response.status_code >= 300:
            raise StorageError(response.status_code)
        return response

    def _signed_url(self, storage_path: str) -> str:
        signed = self._call("POST", f"object/sign/{BUCKET}/{storage_path}", json={"expiresIn": SIGNED_URL_SECONDS})
        return f"{self._base}{signed.json()['signedURL']}"

    def add(self, design_id: str, data: bytes, content_type: str) -> Photo:
        with self._connect() as conn:
            (count,) = conn.execute(
                "select count(*) from public.design_photos where design_id = %s", (design_id,)
            ).fetchone()
        if count >= MAX_PHOTOS_PER_DESIGN:
            raise TooManyPhotos
        extension = content_type.removeprefix("image/").replace("jpeg", "jpg")
        storage_path = f"{design_id}/{uuid4()}.{extension}"  # never the client's file name
        self._call("POST", f"object/{BUCKET}/{storage_path}", content=data,
                   headers={"Content-Type": content_type, "x-upsert": "false"})
        try:
            with self._connect() as conn:
                (photo_id,) = conn.execute(
                    """insert into public.design_photos (design_id, storage_path, content_type, size_bytes)
                       values (%s, %s, %s, %s) returning id::text""",
                    (design_id, storage_path, content_type, len(data)),
                ).fetchone()
        except Exception:
            self._call("DELETE", f"object/{BUCKET}", json={"prefixes": [storage_path]})  # no orphan file
            raise
        return Photo(id=photo_id, url=self._signed_url(storage_path))

    def list(self, design_id: str) -> list[Photo]:
        with self._connect() as conn:
            rows = conn.execute(
                "select id::text, storage_path from public.design_photos where design_id = %s order by created_at",
                (design_id,),
            ).fetchall()
        return [Photo(id=photo_id, url=self._signed_url(path)) for photo_id, path in rows]
