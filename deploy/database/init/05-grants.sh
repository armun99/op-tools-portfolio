#!/bin/bash
set -euo pipefail

# Grant app user access to the exdiff database (MYSQL_USER is set by the mysql image).
mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" <<-EOSQL
  GRANT ALL PRIVILEGES ON \`exdiff\`.* TO '${MYSQL_USER}'@'%';
  FLUSH PRIVILEGES;
EOSQL
