-- =====================================================================
-- CloudClearance MC: real tables (one table per kind of data)
--
-- The system still saves everything in app_state (one row). A trigger then copies
-- that data into these real tables automatically, every time the system saves.
-- Passwords are NOT copied into these tables.
-- Run this whole script in Supabase Studio > SQL Editor. You can run it again any time:
-- it rebuilds only these real tables (app_state, where the system saves, is never touched)
-- and fills them again from app_state.
--
-- Revised November 24, 2026: Fee Management. The settlements table now holds every
-- detail the administrator sets, and settlement_students lists the chosen students of a
-- fee that is only for specific students.
-- =====================================================================

drop trigger if exists cc_sync_tables on app_state;
drop table if exists settlement_students, payment_items, official_receipts, payments, clearance_requests,
                     student_notifications, activity_log, settlements, signatories, school_settings, students cascade;

create table if not exists students (
    id             integer primary key,
    student_number text not null unique,
    full_name      text not null,
    program        text,
    year_level     text,
    contact_no     text,
    current_term   integer,
    start_term     integer,
    status         text
);

-- Fee Management: one row per fee (settlement). An edited fee keeps its old row (status
-- 'replaced'/'removed') so finished terms keep their old amounts; replaces = the older row it took over.
create table if not exists settlements (
    id               text primary key,
    fee_type         text not null,          -- Department fee, Intrams fee, Expo fee, Graduation fee
    name             text not null,
    description      text,
    amount           numeric(10,2) not null check (amount > 0),
    semester         integer not null check (semester in (1, 2)),
    assign_to        text not null,          -- all, years, students
    year_levels      text,                   -- for assign_to = years, for example '4th Year'
    payment_deadline date,
    status           text not null,          -- active, removed, replaced (an older version of an edited fee)
    created_at       timestamptz,
    removed_at       timestamptz,
    replaces         text                    -- id of the older version, if this fee was edited
);

-- The chosen students of a fee that is for specific students only (assign_to = students)
create table if not exists settlement_students (
    settlement_id text    not null references settlements(id),
    student_id    integer not null references students(id),
    primary key (settlement_id, student_id)
);

create table if not exists payments (
    id           integer primary key,
    student_id   integer references students(id),
    term         integer,
    reference_no text,
    method       text,
    purpose      text,
    amount       numeric(10,2),
    paid_at      timestamptz,
    status       text,
    note         text
);

create table if not exists payment_items (
    item_id       bigint generated always as identity primary key,   -- auto-numbered, like AUTO_INCREMENT
    payment_id    integer references payments(id),
    settlement_id text references settlements(id),
    name          text,
    amount        numeric(10,2)
);

create table if not exists official_receipts (
    id                integer primary key,
    payment_id        integer references payments(id),
    student_id        integer references students(id),
    status            text,
    requested_at      timestamptz,
    issued_at         timestamptz,
    receipt_date      date,
    method            text,
    received_from     text,
    confirmed_by      text,
    confirmed_by_role text
);

create table if not exists clearance_requests (
    id           integer primary key,
    student_id   integer references students(id),
    term         integer,
    purpose      text,
    requested_at timestamptz,
    status       text,
    note         text,
    signed_by    text,
    signed_at    timestamptz,
    released_by  text,
    released_at  timestamptz
);

create table if not exists signatories (
    role          text primary key,
    id_number     text,
    full_name     text,
    registered_at timestamptz,
    has_signature boolean
);

create table if not exists school_settings (
    id                   integer primary key default 1,
    semester_now         integer,
    request_open_1st_sem date,
    request_open_2nd_sem date,
    enrollment_open      boolean,
    enrollment_semester  integer,
    enrollment_start     date,
    enrollment_end       date
);

create table if not exists activity_log (
    id         integer primary key,
    logged_at  timestamptz,
    actor      text,
    role       text,
    type       text,
    action     text,
    detail     text,
    student_id integer
);

create table if not exists student_notifications (
    id         integer primary key,
    student_id integer,
    sent_at    timestamptz,
    message    text,
    is_read    boolean
);

-- Same protection as app_state: the public API keys cannot read these tables
alter table students              enable row level security;
alter table settlements           enable row level security;
alter table settlement_students   enable row level security;
alter table payments              enable row level security;
alter table payment_items         enable row level security;
alter table official_receipts     enable row level security;
alter table clearance_requests    enable row level security;
alter table signatories           enable row level security;
alter table school_settings       enable row level security;
alter table activity_log          enable row level security;
alter table student_notifications enable row level security;

-- Turns "" into null before converting text to a date or time
create or replace function cc_ts(t text) returns timestamptz language sql immutable as
  $$ select nullif(t, '')::timestamptz $$;
create or replace function cc_date(t text) returns date language sql immutable as
  $$ select nullif(t, '')::date $$;

-- Copies the system's data (app_state, row 'main') into the real tables
create or replace function cc_sync_tables() returns trigger language plpgsql as $$
declare d jsonb := new.data;
begin
  begin
    truncate settlement_students, payment_items, official_receipts, payments, clearance_requests, student_notifications,
             activity_log, students, settlements, signatories, school_settings restart identity;

    insert into students
    select (s->>'id')::int, s->>'number', s->>'name', s->>'program', s->>'year', s->>'contact',
           (s->>'term')::int, (s->>'startTerm')::int, s->>'status'
    from jsonb_array_elements(coalesce(d->'students', '[]')) s;

    insert into settlements
    select s->>'id', s->>'feeType', s->>'name', nullif(s->>'description', ''), (s->>'amount')::numeric,
           coalesce((s->>'sem')::int, 1),
           case when jsonb_array_length(coalesce(nullif(s->'studentIds', 'null'), '[]')) > 0 then 'students'
                when jsonb_array_length(coalesce(nullif(s->'years', 'null'), '[]')) > 0 then 'years' else 'all' end,
           (select string_agg(y, ', ') from jsonb_array_elements_text(coalesce(nullif(s->'years', 'null'), '[]')) y),
           cc_date(s->>'deadline'),
           case when exists (select 1 from jsonb_array_elements(d->'settlements') x where x->'replaces' ? (s->>'id')) then 'replaced'
                when coalesce(s->>'removed', '') = '' then 'active' else 'removed' end,
           cc_ts(s->>'created'), cc_ts(s->>'removed'),
           s->'replaces'->>0
    from jsonb_array_elements(coalesce(d->'settlements', '[]')) s;

    insert into settlement_students
    select distinct s->>'id', sid::int
    from jsonb_array_elements(coalesce(d->'settlements', '[]')) s,
         jsonb_array_elements_text(coalesce(nullif(s->'studentIds', 'null'), '[]')) sid
    where exists (select 1 from students where id = sid::int);

    insert into payments
    select (p->>'id')::int, (p->>'studentId')::int, (p->>'term')::int, p->>'receiptNo', p->>'method',
           p->>'purpose', (p->>'amount')::numeric, cc_ts(p->>'date'), p->>'status', p->>'note'
    from jsonb_array_elements(coalesce(d->'payments', '[]')) p;

    insert into payment_items (payment_id, settlement_id, name, amount)
    select (p->>'id')::int, i->>'settlementId', i->>'name', (i->>'amount')::numeric
    from jsonb_array_elements(coalesce(d->'payments', '[]')) p,
         jsonb_array_elements(coalesce(p->'items', '[]')) i;

    insert into official_receipts
    select (r->>'id')::int, (r->>'paymentId')::int, (r->>'studentId')::int, r->>'status',
           cc_ts(r->>'created'), cc_ts(r->>'issued'), cc_date(r->>'date'), r->>'method', r->>'name',
           r->'confirmedBy'->>'name', r->'confirmedBy'->>'dept'
    from jsonb_array_elements(coalesce(d->'officialReceipts', '[]')) r;

    insert into clearance_requests
    select (q->>'id')::int, (q->>'studentId')::int, (q->>'term')::int, q->>'purpose', cc_ts(q->>'date'),
           q->>'status', q->>'note', q->'signedBy'->>'name', cc_ts(q->>'signed'),
           case when q->>'status' = 'confirmed' then q->'decidedBy'->>'name' end,
           case when q->>'status' = 'confirmed' then cc_ts(q->>'decided') end
    from jsonb_array_elements(coalesce(d->'requests', '[]')) q;

    insert into signatories
    select k, v->>'idNumber', v->>'name', cc_ts(v->>'created'), coalesce(v->>'signature', '') <> ''
    from jsonb_each(coalesce(d->'signatories', '{}')) as e(k, v)
    where jsonb_typeof(v) = 'object';

    insert into school_settings values (1,
      (d->'settings'->>'schoolSem')::int,
      cc_date(d->'settings'->'requestOpen'->>'1'), cc_date(d->'settings'->'requestOpen'->>'2'),
      (d->'settings'->'enrollment'->>'open')::boolean, (d->'settings'->'enrollment'->>'sem')::int,
      cc_date(d->'settings'->'enrollment'->>'start'), cc_date(d->'settings'->'enrollment'->>'end'));

    insert into activity_log
    select (l->>'id')::int, cc_ts(l->>'time'), l->>'actor', l->>'dept', l->>'type', l->>'action',
           l->>'detail', (l->>'studentId')::int
    from jsonb_array_elements(coalesce(d->'logs', '[]')) l;

    insert into student_notifications
    select (n->>'id')::int, (n->>'studentId')::int, cc_ts(n->>'time'), n->>'text', coalesce((n->>'read')::boolean, false)
    from jsonb_array_elements(coalesce(d->'studentNotifications', '[]')) n;
  exception when others then
    -- Never block the system from saving: keep app_state, and only report the problem
    raise warning 'CloudClearance: could not copy into the real tables: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists cc_sync_tables on app_state;
create trigger cc_sync_tables after insert or update on app_state
  for each row when (new.id = 'main') execute function cc_sync_tables();

-- Fill the real tables now with the data already saved (the version number does not change)
update app_state set data = data where id = 'main';
