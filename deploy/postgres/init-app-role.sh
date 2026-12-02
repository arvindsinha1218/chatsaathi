#!/bin/bash
# Runs once, on first start of an empty Postgres volume, as the superuser.
# Creates the pgvector extension and a NON-superuser application role so that
# row-level security policies actually apply to the application.
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v app_user="$APP_DB_USERNAME" -v app_password="$APP_DB_PASSWORD" -v db="$POSTGRES_DB" <<-'EOSQL'
    CREATE EXTENSION IF NOT EXISTS vector;
    CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    GRANT CONNECT ON DATABASE :"db" TO :"app_user";
    GRANT USAGE, CREATE ON SCHEMA public TO :"app_user";
EOSQL
