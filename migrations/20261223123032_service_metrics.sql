-- Service metrics the site measures on itself, shown on /status.
-- request_metric: one row per API request: the route pattern (never the URL or its query), the status and the time
-- the server took. web_vital: one row per Core Web Vital a visitor's browser reports, by page kind (never the URL).
-- Neither table holds an address, an id or any text a visitor typed. Rows older than 30 days are deleted by the site.
-- Deny by default like every table: row level security on, no policy, no grant; the site's server is the only way in.

create table public.request_metric (
  id bigint generated always as identity primary key,
  route text not null check (length(route) <= 80),
  method text not null check (method in ('GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'HEAD')),
  status smallint not null,
  ms int not null check (ms >= 0),
  db_ms int check (db_ms >= 0),
  created_at timestamptz not null default now()
);
create index request_metric_created on public.request_metric (created_at);
create index request_metric_route_created on public.request_metric (route, created_at);
alter table public.request_metric enable row level security;

create table public.web_vital (
  id bigint generated always as identity primary key,
  name text not null check (name in ('TTFB', 'FCP', 'LCP', 'CLS', 'INP')),
  value double precision not null check (value >= 0 and value < 600000),
  rating text not null check (rating in ('good', 'needs-improvement', 'poor')),
  page text not null check (length(page) <= 40),
  device text not null check (device in ('phone', 'desktop')),
  created_at timestamptz not null default now()
);
create index web_vital_created on public.web_vital (created_at);
alter table public.web_vital enable row level security;
