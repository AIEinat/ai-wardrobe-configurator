import re
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, field_validator

from app.repositories.drafts import Contact, DraftNotFound, DraftStore, RevisionConflict
from app.repositories.photos import MAX_BYTES, Photo, StorageError, TooManyPhotos, sniff_image_type
from app.schemas.design import Design
from app.schemas.response import ApiResponse

router = APIRouter()

NOT_FOUND = "Draft not found or expired"
Token = Annotated[str, Header(alias="X-Draft-Token", min_length=20, max_length=100)]


class CreateDraftRequest(BaseModel):
    design: Design


class SaveDraftRequest(BaseModel):
    design: Design
    revision: int = Field(ge=1)


class SubmitRequest(BaseModel):
    draft_id: UUID
    customer_name: str = Field(min_length=1, max_length=120)
    phone: str
    # Same rule as the database check constraint.
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    customer_notes: str | None = Field(default=None, max_length=2000)
    idempotency_key: str = Field(min_length=16, max_length=128)

    @field_validator("customer_name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("enter your name")
        return value.strip()

    @field_validator("customer_notes")
    @classmethod
    def blank_notes_are_none(cls, value: str | None) -> str | None:
        return (value or "").strip() or None

    @field_validator("phone")
    @classmethod
    def normalise_phone(cls, value: str) -> str:
        phone = re.sub(r"[\s\-().]", "", value)
        if not re.fullmatch(r"\+?[0-9]{7,15}", phone):
            raise ValueError("enter a valid phone number")
        return phone


class DraftCreated(BaseModel):
    draft_id: str
    token: str
    revision: int


class DraftState(BaseModel):
    design: Design
    revision: int


class Saved(BaseModel):
    revision: int


class Submitted(BaseModel):
    reference: str


def _store(request: Request) -> DraftStore:
    store = request.app.state.draft_store
    if store is None:
        raise HTTPException(status_code=503, detail="Saving is not available right now")
    return store


@router.post("/drafts", response_model=ApiResponse[DraftCreated])
def create_draft(body: CreateDraftRequest, request: Request) -> ApiResponse[DraftCreated]:
    store = _store(request)
    request.app.state.draft_limiter.check(request)
    created = store.create(body.design)
    return ApiResponse(success=True, data=DraftCreated(**created.__dict__))


@router.get("/drafts/{draft_id}", response_model=ApiResponse[DraftState])
def get_draft(draft_id: UUID, token: Token, request: Request) -> ApiResponse[DraftState]:
    try:
        stored = _store(request).get(str(draft_id), token)
    except DraftNotFound as error:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from error
    return ApiResponse(success=True, data=DraftState(design=Design.model_validate(stored.design), revision=stored.revision))


@router.put("/drafts/{draft_id}", response_model=ApiResponse[Saved])
def save_draft(draft_id: UUID, body: SaveDraftRequest, token: Token, request: Request) -> ApiResponse[Saved]:
    if body.design.design_id != str(draft_id):
        raise HTTPException(status_code=400, detail="Design does not belong to this draft")
    try:
        revision = _store(request).save(str(draft_id), token, body.design, body.revision)
    except DraftNotFound as error:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from error
    except RevisionConflict as error:
        raise HTTPException(status_code=409, detail="This draft was changed in another tab") from error
    return ApiResponse(success=True, data=Saved(revision=revision))


@router.post("/requests", response_model=ApiResponse[Submitted])
def submit_request(body: SubmitRequest, token: Token, request: Request) -> ApiResponse[Submitted]:
    store = _store(request)
    request.app.state.draft_limiter.check(request)
    contact = Contact(customer_name=body.customer_name, phone=body.phone, email=str(body.email),
                      customer_notes=body.customer_notes)
    try:
        reference = store.submit(str(body.draft_id), token, contact, body.idempotency_key)
    except DraftNotFound as error:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from error
    return ApiResponse(success=True, data=Submitted(reference=reference))


PHOTO_UNAVAILABLE = "Photo upload is not available right now"


class PhotoOut(BaseModel):
    id: str
    url: str


async def _read_limited(request: Request) -> bytes:
    if int(request.headers.get("content-length") or 0) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="The photo is larger than 10 MB")
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=413, detail="The photo is larger than 10 MB")
    return bytes(data)


def _photos(request: Request, draft_id: UUID, token: str):
    store = request.app.state.photo_store
    if store is None:
        raise HTTPException(status_code=503, detail=PHOTO_UNAVAILABLE)
    try:
        _store(request).get(str(draft_id), token)  # only the draft's owner may see or add photos
    except DraftNotFound as error:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from error
    return store


@router.post("/drafts/{draft_id}/photos", response_model=ApiResponse[PhotoOut])
async def upload_photo(draft_id: UUID, token: Token, request: Request) -> ApiResponse[PhotoOut]:
    """The request body is the image file itself (JPEG, PNG or WebP, at most 10 MB)."""
    request.app.state.draft_limiter.check(request)
    store = await run_in_threadpool(_photos, request, draft_id, token)
    data = await _read_limited(request)
    content_type = sniff_image_type(data)
    if content_type is None:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG or WebP photo")
    try:
        photo: Photo = await run_in_threadpool(store.add, str(draft_id), data, content_type)
    except TooManyPhotos as error:
        raise HTTPException(status_code=409, detail="A design can have at most 5 photos") from error
    except StorageError as error:
        raise HTTPException(status_code=503, detail=PHOTO_UNAVAILABLE) from error
    return ApiResponse(success=True, data=PhotoOut(id=photo.id, url=photo.url))


@router.get("/drafts/{draft_id}/photos", response_model=ApiResponse[list[PhotoOut]])
def list_photos(draft_id: UUID, token: Token, request: Request) -> ApiResponse[list[PhotoOut]]:
    store = _photos(request, draft_id, token)
    try:
        photos = store.list(str(draft_id))
    except StorageError as error:
        raise HTTPException(status_code=503, detail=PHOTO_UNAVAILABLE) from error
    return ApiResponse(success=True, data=[PhotoOut(id=p.id, url=p.url) for p in photos])
