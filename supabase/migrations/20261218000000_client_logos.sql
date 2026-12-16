-- Client logos: each client's website (its icon is shown as the logo) and an optional logo image URL.
alter table public.clients add column if not exists website text not null default ''
  check (char_length(website) <= 200);
alter table public.clients add column if not exists logo_url text not null default ''
  check (char_length(logo_url) <= 500);
