-- Los roles del navegador (anon y authenticated) conservaban TRUNCATE, REFERENCES,
-- TRIGGER y MAINTAIN sobre las tablas públicas por los privilegios por defecto.
-- La API (PostgREST) nunca los usa y RLS no aplica a TRUNCATE, así que se retiran:
-- solo el dueño de las tablas y service_role los mantienen.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;

do $$
begin
  -- MAINTAIN existe desde PostgreSQL 17.
  if current_setting('server_version_num')::int >= 170000 then
    execute 'revoke maintain on all tables in schema public from anon, authenticated';
    execute 'alter default privileges for role postgres in schema public revoke maintain on tables from anon, authenticated';
  end if;
end
$$;
