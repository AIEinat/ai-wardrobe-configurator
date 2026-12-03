"""Persistence of customer drafts and quotation requests in Supabase Postgres.

Model and decisions: docs/data-model.html. A draft is reachable only with its anonymous session
token; the database keeps a SHA-256 hash of it, never the token itself. Submission turns the
draft into immutable revision 1 and creates the quotation request in one transaction.
"""

import hashlib
import secrets
from collections.abc import Callable
from contextlib import AbstractContextManager
from dataclasses import dataclass

from psycopg import Connection
from psycopg.types.json import Jsonb

from app.schemas.design import Design

DRAFT_TTL = "30 days"  # decision Q1: unsubmitted drafts expire 30 days after their last save

Connect = Callable[[], AbstractContextManager[Connection]]


class DraftNotFound(Exception):
    """Unknown id, wrong token, expired or already submitted: indistinguishable on purpose."""


class RevisionConflict(Exception):
    """The draft was saved elsewhere (another tab) since the caller's revision."""


@dataclass(frozen=True)
class NewDraft:
    draft_id: str
    token: str
    revision: int


@dataclass(frozen=True)
class StoredDraft:
    design: dict
    revision: int


@dataclass(frozen=True)
class Contact:
    customer_name: str
    phone: str
    email: str
    customer_notes: str | None


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class DraftStore:
    def __init__(self, connect: Connect):
        self._connect = connect

    def create(self, design: Design) -> NewDraft:
        token = secrets.token_urlsafe(32)
        with self._connect() as conn:
            conn.execute(
                """insert into public.designs (id, origin, draft, session_token_hash, expires_at)
                   values (%s, 'customer', %s, %s, now() + %s::interval)""",
                (design.design_id, Jsonb(design.model_dump(mode="json")), hash_token(token), DRAFT_TTL),
            )
        return NewDraft(draft_id=design.design_id, token=token, revision=1)

    def get(self, draft_id: str, token: str) -> StoredDraft:
        with self._connect() as conn:
            row = conn.execute(
                """select draft, draft_revision from public.designs
                   where id = %s and session_token_hash = %s and state = 'draft' and expires_at > now()""",
                (draft_id, hash_token(token)),
            ).fetchone()
        if row is None:
            raise DraftNotFound
        return StoredDraft(design=row[0], revision=row[1])

    def save(self, draft_id: str, token: str, design: Design, base_revision: int) -> int:
        """Stores the new state if nobody saved since base_revision; returns the new revision."""
        with self._connect() as conn:
            row = conn.execute(
                """update public.designs
                   set draft = %s, draft_revision = draft_revision + 1, expires_at = now() + %s::interval
                   where id = %s and session_token_hash = %s and state = 'draft' and expires_at > now()
                     and draft_revision = %s
                   returning draft_revision""",
                (Jsonb(design.model_dump(mode="json")), DRAFT_TTL, draft_id, hash_token(token), base_revision),
            ).fetchone()
        if row is not None:
            return row[0]
        self.get(draft_id, token)  # raises DraftNotFound when the draft itself is not reachable
        raise RevisionConflict

    def submit(self, draft_id: str, token: str, contact: Contact, idempotency_key: str) -> str:
        """Creates the immutable version and the quotation request; returns the request reference.

        A retry with the same idempotency key after a success returns the same reference.
        """
        with self._connect() as conn, conn.transaction():
            done = conn.execute(
                "select reference from public.quotation_requests where idempotency_key = %s and design_id = %s",
                (idempotency_key, draft_id),
            ).fetchone()
            if done is not None:
                return done[0]
            row = conn.execute(
                """select draft from public.designs
                   where id = %s and session_token_hash = %s and state = 'draft' and expires_at > now()
                   for update""",
                (draft_id, hash_token(token)),
            ).fetchone()
            if row is None:
                raise DraftNotFound
            design = Design.model_validate(row[0])  # revalidate on the server before committing
            (version_id,) = conn.execute(
                """insert into public.design_versions
                     (design_id, revision, design, schema_version, catalog_version, author_kind)
                   values (%s, 1, %s, %s, %s, 'customer') returning id""",
                (draft_id, Jsonb(design.model_dump(mode="json")), design.schema_version, design.catalog_version),
            ).fetchone()
            conn.execute(
                """update public.designs
                   set state = 'submitted', draft = null, session_token_hash = null, expires_at = null,
                       current_version_id = %s
                   where id = %s""",
                (version_id, draft_id),
            )
            (reference,) = conn.execute(
                """insert into public.quotation_requests
                     (design_id, submitted_version_id, customer_name, phone, email, customer_notes, idempotency_key)
                   values (%s, %s, %s, %s, %s, %s, %s) returning reference""",
                (draft_id, version_id, contact.customer_name, contact.phone, contact.email,
                 contact.customer_notes, idempotency_key),
            ).fetchone()
            return reference
