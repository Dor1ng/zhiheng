#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname zhiheng <<'SQL'
\getenv app_password APP_PASSWORD
CREATE ROLE zhiheng LOGIN PASSWORD :'app_password';
ALTER DATABASE zhiheng OWNER TO zhiheng;
GRANT USAGE, CREATE ON SCHEMA public TO zhiheng;
SQL
