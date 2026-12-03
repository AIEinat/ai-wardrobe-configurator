"""Staff-side reads: who is active staff, and the quotation requests they work on."""

from dataclasses import dataclass
from datetime import datetime

from app.repositories.drafts import Connect

STATUSES = ("new", "under_review", "quoted", "closed")


@dataclass(frozen=True)
class StaffProfile:
    id: str
    display_name: str


@dataclass(frozen=True)
class RequestSummary:
    reference: str
    customer_name: str
    email: str
    phone: str
    wardrobe_type: str
    width_mm: int
    height_mm: int
    depth_mm: int
    status: str
    submitted_at: datetime
    revision: int


class StaffStore:
    def __init__(self, connect: Connect):
        self._connect = connect

    def active_profile(self, user_id: str) -> StaffProfile | None:
        with self._connect() as conn:
            row = conn.execute(
                "select id::text, display_name from public.staff_profiles where id = %s and is_active",
                (user_id,),
            ).fetchone()
        return StaffProfile(*row) if row else None

    def list_requests(self, limit: int = 200) -> list[RequestSummary]:
        # shortcut: one page of the newest requests; add paging when there are more than `limit`.
        with self._connect() as conn:
            rows = conn.execute(
                """select r.reference, r.customer_name, r.email, r.phone,
                          v.design->>'wardrobe_type',
                          (v.design->'dimensions_mm'->>'width')::int,
                          (v.design->'dimensions_mm'->>'height')::int,
                          (v.design->'dimensions_mm'->>'depth')::int,
                          r.status::text, r.submitted_at, cur.revision
                   from public.quotation_requests r
                   join public.design_versions v on v.id = r.submitted_version_id
                   join public.designs d on d.id = r.design_id
                   join public.design_versions cur on cur.id = d.current_version_id
                   order by r.submitted_at desc
                   limit %s""",
                (limit,),
            ).fetchall()
        return [RequestSummary(*row) for row in rows]
