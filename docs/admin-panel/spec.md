# Admin panel (staff dashboard): feature spec

**Status:** approved 2026-12-10 (C1, C2 and the permission matrix confirmed; PRD.md updated).
Items still marked **Decision needed** are listed in §9 and do not block steps 1–4 of §10.
**Source:** [questionnaire](questionnaire.html), [PRD.md](../../PRD.md) §2, §3.3, FR-08, §8, §16.

## 1. Summary of the answers

| # | Topic | Answer |
|---|---|---|
| 1 | Roles | Roles by area: sales, design, production; each sees what is relevant to it. |
| 2 | Sign-in | Email and password, password reset by email. |
| 3 | Home screen | Requests table with search, filter by status, sort by date. |
| 4 | Request statuses | Two only: open and closed. Everything else goes in notes. |
| 5 | Request screen | Activity timeline: everything that happened, in time order. |
| 6 | Editing designs | View and notes only. Staff do not change the customer's design. |
| 7 | Quotation | Line items (item, quantity, unit price) with a computed total. |
| 8 | Delivery | Email from the system with the quotation PDF attached. |
| 9 | New-request alerts | WhatsApp or SMS to the on-duty employee, and an in-panel bell with a counter. |
| 10 | Beyond MVP | Statistics: request counts, quotations closed, handling time. |

## 2. Conflicts with the approved PRD

| ID | Answer | PRD today | Effect |
|---|---|---|---|
| C1 | Roles by area (Q1) | §2: one staff role; "a separate administrative role hierarchy is not approved". | Adds roles and a permission matrix (§4). Update §2 and decision 12. |
| C2 | View and notes only (Q6) | FR-08, §3.3 steps 3–4, AC-09: staff edit designs, use AI and save versions. FR-06: the agent works in the staff editor. | Removes staff editing, staff AI and staff versions from the MVP. A quotation always prices the submitted version. Update FR-08, FR-06, §3.3, AC-09, decision 12. |
| C3 | Open / closed only (Q4) | §8 proposed `new, under_review, quoted, closed` (not approved); the DB enum already has these four. | Needs a migration (§7). "Quoted" is no longer a status; it is read from the quotation record. |

**Approved 2026-12-10:** C1 and C2, and PRD.md was updated to match (decision 12, §2, §3.3, FR-06,
FR-08, §6, §8, AC-09, phase 7). C3 replaces a proposal only.

## 3. Screens

### 3.1 Sign-in (exists)
Email and password through Supabase Auth (`/api/staff/sign-in`, already built). To add: a "forgot
password" link that sends Supabase's reset email, and a page to set a new password. Accounts are
created by invitation only (no self sign-up). An inactive profile cannot sign in (`is_active`, exists).

### 3.2 Requests table (home)
- Columns: reference, customer name, submitted date, status (open/closed), latest quotation state
  (none / draft / sent / accepted / declined), last activity.
- Search: reference, customer name, phone, email. Columns the role may not see are not searchable
  for that role.
- Filter: open / closed / all (default: open). Sort: submitted date or last activity, newest first.
- Bell in the header: count of requests submitted since the employee last opened them. Opening a
  request clears it for that employee.
- The list endpoint exists (`GET /api/staff/requests`); add search, filter, sort and paging on the
  server.

### 3.3 Request screen: timeline
- Header: reference, status, customer contact (if the role allows), open/close action.
- Read-only design: 3D preview, dimensions, interior, materials, validation result, and downloads
  of the technical PDF and BOM. No editor and no AI.
- Timeline, newest first, one entry per event: submitted; viewed for the first time (by whom);
  note added; status changed; quotation drafted / updated; quotation sent (or send failed);
  quotation accepted / declined (recorded by staff).
- A note box at the bottom of the timeline. Notes are internal, never sent to the customer.
  Production can address notes to "the carpenter" just by writing them (no extra routing in MVP).

### 3.4 Quotation editor
- Line items: description, quantity, unit, unit price. Total = sum of quantity × unit price, computed
  on the server; the client value is display only.
- Fields that already exist on `quotations`: currency (default ILS), includes VAT, valid until,
  terms.
- Always tied to the request's submitted design version (follows from C2).
- Actions: save draft, preview PDF, send by email.

### 3.5 Statistics
For a chosen period: requests received, quotations sent, quotations accepted / declined, requests
closed, median time from submission to first quotation sent, and from submission to close. Every
figure is computed from `quotation_requests`, `quotations` and the timeline events. No manual
numbers.

## 4. Roles and permissions (approved 2026-12-10)

| Action | Sales | Design | Production |
|---|---|---|---|
| See requests table | ✓ | ✓ | ✓ |
| See customer phone and email | ✓ | name only | name only |
| See design, 3D, technical PDF, BOM | ✓ | ✓ | ✓ |
| Add notes | ✓ | ✓ | ✓ |
| Open / close request | ✓ | | |
| Create, edit and send quotations | ✓ | | |
| See prices and quotations | ✓ | | |
| See statistics | ✓ | | |
| Receive new-request alerts | on-duty only | | |

- One role per employee, stored on `staff_profiles` and enforced server-side on every endpoint and
  in RLS. Hiding something in the UI is not the protection.
- Nobody manages users from the panel (there is no admin role). Inviting staff and setting roles is
  done by the developer in Supabase. **Decision needed** if the business wants this in the panel.

## 5. Notifications

- **In-panel bell:** §3.2. Updates on page load and every 60 s (no realtime in MVP).
- **WhatsApp / SMS to the on-duty employee:** on each new request, send one message to the
  employee who is on duty.
  - The message carries the reference and a link to the panel only. No customer name, phone or
    design details, so personal data does not pass through the messaging provider.
  - "On duty" (proposed): one sales employee is marked on duty in their profile. **Decision needed**
    on who sets this and whether it rotates.
  - A provider is required (WhatsApp Business API or SMS, for example Twilio). **Decision needed**:
    provider, cost and the phone number used.
  - A failed send is recorded in the timeline and never blocks the customer's submission.

## 6. Quotation delivery by email

- Sent from the system to the customer's email on the request, with a quotation PDF attached
  (separate from the technical package PDF: customer-facing, Hebrew, RTL, line items, total, VAT,
  validity, terms).
- Status becomes `sent` with `delivery_channel = 'email'` only after the provider accepts the
  message; the provider's message id goes in `delivery_ref`. On failure the quotation stays `draft`
  and the timeline shows the error (PRD §9: never claim delivery without confirmation).
- **Decision needed:** email provider (for example Resend or SendGrid), sender address and domain,
  PDF branding.

## 7. Data changes

| Change | Why |
|---|---|
| `request_status` → `open`, `closed`; migrate `new`, `under_review`, `quoted` → `open`. | C3 |
| `staff_profiles.role` (`sales`, `design`, `production`), `staff_profiles.on_duty`, `staff_profiles.phone`. | §4, §5 |
| `quotation_lines` (quotation_id, position, description, quantity, unit, unit_price). `quotations.amount` becomes the server-computed total. | §3.4 |
| `request_events` gets a `kind` column and a small `data` JSON, so it holds every timeline event, not only status changes. | §3.3 |
| `request_views` (request_id, staff_id, first_seen_at) for the bell counter and the "viewed" event. | §3.2 |
| `notification_log` (request_id, channel, recipient staff, outcome, provider ref). | §5 |

## 8. Out of scope for this feature
Editing designs and AI in the staff panel (C2), user management in the panel, catalog editing (PRD
decision 09), WhatsApp or SMS delivery of quotations to customers, a customer-facing quotation page,
customer list / CRM, audit log beyond the request timeline.

## 9. Open decisions
1. How the on-duty employee is chosen; messaging provider and number (blocks step 6).
2. Email provider, sender domain, quotation PDF branding (blocks step 5).
3. When closing a request, should staff pick an outcome (won / lost / no answer)? Statistics can
   already use quotation accepted / declined, so this is optional.

Resolved 2026-12-10: roles (C1), view and notes only (C2), the permission matrix in §4 (design and
production see the customer's name only).

## 10. Suggested order of work
1. Roles + RLS + status migration (C1, C3), with tests for each role's access.
2. Requests table: search, filter, sort, bell.
3. Request screen: read-only design, timeline, notes.
4. Quotation editor with line items and the quotation PDF.
5. Email sending.
6. WhatsApp/SMS alert to the on-duty employee.
7. Statistics.
