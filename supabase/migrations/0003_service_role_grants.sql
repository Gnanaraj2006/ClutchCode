-- Service role bypasses RLS but still needs table privileges when tables were
-- created manually in the SQL Editor instead of via Supabase CLI migrations.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Keep privileges for tables added later.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
