# 2026-12-03: Customer photos in Supabase Storage (branch `feature/design-photos`)

## Asked
Add storage to the app with the Supabase CLI: a button with which the customer adds a photo of
a wardrobe, saved in Supabase Storage.

## Done
- Migration `20261203185404_design_photos.sql`, created with `supabase migration new` and applied
  with `supabase db push`:
  - private bucket `design-photos` (10 MB, jpeg/png/webp);
  - table `public.design_photos`, linked to a design with `on delete cascade`;
  - RLS on, no grants to anon or authenticated, service_role granted.
- `SUPABASE_SECRET_KEY` added to `backend/.env` from `supabase projects api-keys --reveal`,
  without printing it.
- Backend:
  - `app/repositories/photos.py` holds `PhotoStore`. It uploads through the Storage REST API with
    the secret key. The object path is `{design_id}/{uuid}.{ext}` and never uses the client's file
    name. The file is removed if the row insert fails. Photos are returned as signed URLs valid for
    one hour.
  - `sniff_image_type`: the real type comes from the file's first bytes, so SVG and HTML are
    refused.
  - Limits: 5 photos per design, 10 MB each (checked while streaming).
  - Endpoints `POST|GET /api/drafts/{id}/photos` need the draft token. The request body is the raw
    file, so the `python-multipart` dependency isn't needed.
- Frontend: the review page has a "Photos of a wardrobe (optional)" block with an "Add a photo"
  button, thumbnails and a status line (role=status). Photos load again on return.
- Staff badges: `requests.js` reuses the sample page's colours. Those arbitrary colour classes are
  not in `styles.css` either; that problem predates this branch.

## Important finding
- Regenerating `styles.css` with the README's Tailwind command reverts the accessibility contrast
  fixes. PR #5 edited the generated CSS (#c2652a -> #9b4c1c) but not `stitch/tailwind.config.js`. I
  did not regenerate. The config should be fixed before anyone regenerates.

## Verified
- pytest: 112 passed, including 14 new photo tests. node: 3 + 5.
- Browser E2E: uploaded a test PNG on the review page. The thumbnail showed from a signed
  `*.supabase.co` URL and came back after a reload. `supabase storage ls` showed the object; the
  DB row was image/png, 6301 bytes. An unsigned public URL is refused (400). The test object (via
  `supabase storage rm`) and the test draft were then removed.
- `supabase db advisors`: one WARN, leaked-password protection disabled (Auth; HIBP likely needs
  the Pro plan).

## Open
- Expired drafts are deleted by pg_cron and their photo rows cascade away, but the files stay in
  Storage, because SQL cannot delete Storage objects. A cleanup job is needed.
- Staff cannot see the photos yet; the request detail page is still example content.
- There is no delete button for a photo.
