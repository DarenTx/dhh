-- Expense title/description split (2026-12-24).
-- `description` had been doing two jobs: the short "what was this" label
-- shown in lists/feeds and the long audit trail (settlement mechanics,
-- invoice numbers, why nothing is owed). `title` takes the short label;
-- descriptions are preserved untouched.
--
-- title stays nullable at the database level: the production frontend
-- (which does not know about title yet) must keep inserting expenses
-- until it merges. The new form, Telegram bot, and AI extraction all
-- write a title, and displays fall back to the description when a
-- title is missing. A check constraint keeps present titles non-empty
-- and list-sized.

alter table public.expenses add column if not exists title text;

alter table public.expenses drop constraint if exists expenses_title_sane;
alter table public.expenses add constraint expenses_title_sane
  check (title is null or (btrim(title) <> '' and char_length(title) <= 120));

comment on column public.expenses.title is
  'Short human label for lists/feeds (e.g. "OGE electric — 1818 Ronald"). '
  'The full audit trail stays in description. Nullable for rows written '
  'by older clients; displays fall back to description.';

-- Backfill titles for the 38 expenses that existed on 2026-12-24,
-- generated from their descriptions and spot-checked by Daren.
-- Keyed by id and only filling blanks, so it is a no-op on a fresh
-- database and never overwrites a title someone set by hand.
update public.expenses e
set title = v.title
from (values
  ('a5987efe-fc88-4f8d-b933-c45a89764a1d', 'Key organizer binder'),
  ('f2776b53-e3d5-4ced-af80-b1735d402c12', 'Death certificate fees — 1002 Elm'),
  ('c2f9cbc4-5891-424d-aec1-787718cab704', 'Cedar boards — 503 S 3rd'),
  ('fec0db95-5168-4e7a-b313-8d408deaaef6', 'Cellular shades (blinds) — 503 S 3rd'),
  ('57442756-ebbf-4359-97ef-c4b75116cf95', 'Paintbrush and adhesive — 503 S 3rd'),
  ('43318a86-57f7-40fa-8322-db409f5378a4', 'Drop cloth — 503 S 3rd'),
  ('37df7dcd-ec9a-426e-87a3-ed8b169431a6', 'Momentum make-ready #52226 — 503 S 3rd'),
  ('6c0b6734-75e1-44cb-8ce8-813305cfbd96', 'Momentum make-ready items #52726 — 503 S 3rd'),
  ('fdcdfa62-9c5c-4c67-b887-510bdaf87d77', 'Labor, project list Apr–Jun — 503 S 3rd'),
  ('9cb9a7db-16a7-4065-83ff-911387c2b8c3', 'Mowing in June — 503 S 3rd'),
  ('319cd601-15e7-465b-a67e-2c26f47feb27', 'Natural gas — 503 S 3rd'),
  ('52d9d823-20f8-4a77-a455-06a1abcbf699', 'Natural gas — 1818 Ronald'),
  ('af41402a-eab9-4faa-a18b-7a253de58967', 'Momentum lock-out/legal/trash-out #8326 — 1818 Ronald'),
  ('01a19d83-ab97-41bd-84fc-b46568d3de70', 'Hot water tank replacement — 503 S 3rd'),
  ('83e3fea6-c2c3-41ee-8c93-5ac422b64a0c', 'Gas, Oklahoma trip Aug 2026'),
  ('272656f8-b6df-431c-a3c1-17b92be16158', 'Lunch (Daren)'),
  ('e916bf23-538c-4ecd-9286-0f53e5c0e655', 'Meal with Kindra — Longhorn Steakhouse'),
  ('10b492b9-7c14-4f7c-ac89-82bfe6d569ff', 'Checks'),
  ('59fb3801-10d3-4de7-8ddd-9dce662c94dc', 'Natural gas — 1818 Ronald'),
  ('6ea949b0-9dcf-43e9-8466-ea32bb0e6450', 'Natural gas — 503 S 3rd'),
  ('68074db5-c716-46e3-8dc5-1703a7c1058d', 'Legal fees, cloud title — 1002 Elm'),
  ('580e8aa2-7247-4dd2-81c7-4666b7d182cc', 'Momentum roofing replacement #10826 — 12505 S Park'),
  ('ab9dabe9-2c55-4b5e-91a3-1db2ccb6ea75', 'Kitchen repainting — 1818 Ronald'),
  ('1740958e-c6e2-42cf-b043-0ddd599763ad', 'Cabinet hinges — 1818 Ronald'),
  ('f18b260c-597f-4fd2-a2fc-6897465a276c', 'City of Yukon water/trash — 1818 Ronald'),
  ('1a5213f5-2fea-415b-ba7a-8c134e14f12d', 'Momentum make-ready rehab #101926 — 1818 Ronald'),
  ('fa155f0b-e0f1-4bfb-93c2-97c66ef86e17', 'Cabinet pulls — 1818 Ronald'),
  ('43278f31-f54e-4266-8e1d-c709973b1212', 'Cabinet hinges (black) — 1818 Ronald'),
  ('f80be9bd-3abd-4f0c-89d8-daf8ddd0bf79', 'Cabinet pulls and hinges — 1818 Ronald'),
  ('53680a4a-30f3-4e78-a43a-ab9f23a1c55e', 'OGE electric — 1818 Ronald'),
  ('c3f2aa4e-c033-469f-b4c9-eb9fe4f6fc03', 'Cabinet painting — 1818 Ronald'),
  ('6d3ad7c3-1a64-4896-948c-8682a4705022', 'Cabinet handle pulls — 1818 Ronald'),
  ('50142403-9230-4a0f-a1c7-6305ac8b1351', 'Cabinet pulls/hinges — 1818 Ronald'),
  ('5d0fcf27-57d0-4df7-8ff2-b518f79cc62f', 'Amtrak Fort Worth to Oklahoma City'),
  ('00d3b2c6-400e-420a-bad4-059efa66ccf3', 'Tesla Supercharging'),
  ('07431623-f0f7-4365-9d6e-42fdb0dafbd4', 'Mileage: drive home from 512 S 3rd (230 mi)'),
  ('bbd681c8-7c00-40e5-a7f8-3f027405a623', 'Sympathy card printing — 503 S 3rd'),
  ('d42b2feb-9a5e-4631-80af-66689ab944d9', 'Property taxes 2026 — 524 S 3rd')
) as v(id, title)
where e.id = v.id::uuid and e.title is null;
