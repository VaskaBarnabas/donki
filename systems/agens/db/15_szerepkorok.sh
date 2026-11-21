#!/bin/sh
# Legkisebb jogosultság az agens-db-ben: a szolgáltatások nem a postgres szuperfelhasználóval lépnek be.
#   agens_app  – a portál, az ágens és a háttérfigyelő (natívan fut): az agens, langgraph, ertekeles és ucp séma
#                tulajdonosa (a LangGraph checkpointer maga hozza létre a tábláit), de nem szuperfelhasználó
#   ucp_atjaro – a UCP-átjáró (konténer): csak az ucp séma három táblája, sor szintű írással, DDL nélkül
# Új adatbázisnál az init futtatja (a 10–14. fájlok után). Idempotens, így meglévő adatbázisra is lefuttatható
# (a jelszavak a konténer környezetéből jönnek, ezért előtte: npm run stack:secrets és a konténer újraindítása):
#   docker compose --env-file .env.local --env-file .env.stack up -d agens-db
#   docker compose --env-file .env.local --env-file .env.stack exec agens-db sh /docker-entrypoint-initdb.d/15_szerepkorok.sh
set -e
: "${AGENS_APP_DB_PASSWORD:?hiányzik az AGENS_APP_DB_PASSWORD (npm run stack:secrets)}"
: "${UCP_DB_PASSWORD:?hiányzik az UCP_DB_PASSWORD (npm run stack:secrets)}"

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname "${POSTGRES_DB:-postgres}" \
  -v agens_jelszo="$AGENS_APP_DB_PASSWORD" -v ucp_jelszo="$UCP_DB_PASSWORD" <<'SQL'
select 'create role agens_app login' where not exists (select from pg_roles where rolname = 'agens_app') \gexec
select 'create role ucp_atjaro login' where not exists (select from pg_roles where rolname = 'ucp_atjaro') \gexec
alter role agens_app with login nosuperuser nocreatedb nocreaterole password :'agens_jelszo';
alter role ucp_atjaro with login nosuperuser nocreatedb nocreaterole password :'ucp_jelszo';

-- a LangGraph checkpointer setup()-ja „create schema if not exists langgraph”-ot futtat: ehhez adatbázis-szintű CREATE kell
grant connect, create on database postgres to agens_app;
grant connect on database postgres to ucp_atjaro;

-- a public sémában senki ne hozhasson létre objektumot (Postgres 15 előtti alapértelmezés kiváltása)
revoke create on schema public from public;

-- az alkalmazás sémái és minden bennük lévő objektum az agens_app-é
do $$
declare
  s text;
  r record;
begin
  foreach s in array array['agens', 'langgraph', 'ertekeles', 'ucp'] loop
    if exists (select from pg_namespace where nspname = s) then
      execute format('alter schema %I owner to agens_app', s);
      for r in select c.relname, c.relkind from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = s and c.relkind in ('r', 'p', 'v', 'm', 'S')
                 -- a táblához kötött (identity/serial) sorozat a táblájával együtt vált tulajdonost
                 and not exists (select from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype in ('a', 'i')) loop
        execute format('alter %s %I.%I owner to agens_app',
          case r.relkind when 'S' then 'sequence' when 'v' then 'view' when 'm' then 'materialized view' else 'table' end, s, r.relname);
      end loop;
      for r in select p.oid::regprocedure as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = s loop
        execute format('alter routine %s owner to agens_app', r.fn);
      end loop;
    end if;
  end loop;
end $$;

-- a UCP-átjáró: csak a saját három táblája, törlés és DDL nélkül
grant usage on schema ucp to ucp_atjaro;
grant select, insert, update on ucp.checkout, ucp.idempotencia, ucp.webhook to ucp_atjaro;
grant usage, select on all sequences in schema ucp to ucp_atjaro;
SQL
echo "agens-db szerepkörök rendben (agens_app, ucp_atjaro)"
