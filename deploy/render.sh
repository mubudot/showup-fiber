#!/bin/sh
# Render locally on the destination. Does not install, start or reload anything.
set -eu
umask 077
cd "$(dirname "$0")"
: "${SERVICE_PREFIX:?}" "${BACKEND_ORIGIN:?}" "${PAGES_ORIGIN:?}" "${TLS_CHAIN:?}" "${TLS_KEY:?}" "${OUTPUT_DIR:?}"
python3 - <<'PY'
import os, re
for key, pattern in [
    ("SERVICE_PREFIX", "[a-z][a-z0-9-]{0,18}"),
    ("BACKEND_ORIGIN", r"https://[a-z0-9.-]+"),
    ("PAGES_ORIGIN", r"https://[a-z0-9.-]+"),
    ("TLS_CHAIN", r"/[a-zA-Z0-9_./-]+"),
    ("TLS_KEY", r"/[a-zA-Z0-9_./-]+"),
    ("OUTPUT_DIR", r"/[a-zA-Z0-9_./-]+"),
]:
    if not re.fullmatch(pattern, os.environ[key]):
        raise SystemExit("Invalid " + key)
PY
export BACKEND_HOST="${BACKEND_ORIGIN#https://}"
LOOPBACK=$(printf '%d.%d.%d.%d' 127 0 0 1)
export LOOPBACK
NODE_UNITS=
for role in seller alice bob; do
    NODE_UNITS="${NODE_UNITS:+$NODE_UNITS }showup-fnn@${role}.service"
done
export NODE_UNITS
mkdir -p "$OUTPUT_DIR"
for name in showup-fnn@.service showup-live.service; do
    envsubst '${SERVICE_PREFIX} ${NODE_UNITS}' < "$name" > "$OUTPUT_DIR/$name"
done
envsubst '${BACKEND_ORIGIN} ${PAGES_ORIGIN}' < live.env.example > "$OUTPUT_DIR/live.env"
envsubst '${LOOPBACK} ${BACKEND_HOST} ${TLS_CHAIN} ${TLS_KEY}' < nginx.conf.template > "$OUTPUT_DIR/showup.conf"
