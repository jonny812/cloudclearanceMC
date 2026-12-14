-- CloudClearance MC: the table that holds the whole system's data (quick live version).
-- Spring Boot runs this file every time it starts; "if not exists" keeps the saved data.
create table if not exists app_state (
    id         text primary key,
    data       jsonb       not null,
    version    bigint      not null default 0,
    updated_at timestamptz not null default now()
);
