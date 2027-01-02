#!/bin/sh
set -e

# Default backend host if not set
API_BACKEND_HOST=${API_BACKEND_HOST:-schnappy-gateway}
if [ -z "$DNS_RESOLVER" ]; then
  echo "ERROR: DNS_RESOLVER env var not set" >&2
  exit 1
fi

envsubst '${API_BACKEND_HOST} ${DNS_RESOLVER}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf

exec nginx -g 'daemon off;'
