#!/bin/sh
# Builds the Shell and Operations images and checks each one under the hardening HookFerry-Backend's Compose file
# applies: user 101, a read-only root with a small /tmp in memory, no capabilities, no new privileges and a 64 MiB
# memory limit. Pushes nothing. Run from the repository root: sh scripts/smoke-test-images.sh
# The images are tagged hookferry-shell:<tag> and hookferry-operations:<tag>, with IMAGE_TAG (default: smoke).
set -eu

tag="${IMAGE_TAG:-smoke}"
# A query value that must never appear in a container's log.
marker="smoke-log-marker-$$"

cleanup() {
  docker rm -f hookferry-smoke-shell hookferry-smoke-operations >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# fetch <container> <path>: the response headers, retried while the server starts. The body goes to wget's standard
# output and is discarded here: Git Bash would rewrite a /dev/null argument for docker.exe.
fetch() {
  attempt=0
  until headers=$(docker exec "$1" wget -q -S -O - "http://127.0.0.1:8080$2" 2>&1 >/dev/null); do
    attempt=$((attempt + 1))
    [ "$attempt" -lt 20 ] || fail "$1 does not serve $2"
    sleep 1
  done
  printf '%s\n' "$headers"
}

# check <name> <path> <expected Cache-Control> [<path> <expected Cache-Control> ...]
check() {
  name=$1
  shift
  container="hookferry-smoke-$name"
  docker build --tag "hookferry-$name:$tag" --file "apps/$name/Dockerfile" .
  docker run --detach --name "$container" --user 101:101 --read-only --tmpfs /tmp:size=8m \
    --cap-drop ALL --security-opt no-new-privileges:true --memory 64m "hookferry-$name:$tag" >/dev/null

  [ "$(docker exec "$container" id -u)" = 101 ] || fail "$name does not run as user 101"
  while [ $# -ge 2 ]; do
    fetch "$container" "$1" | grep -qi "cache-control: $2" || fail "$name: $1 is not served with Cache-Control: $2"
    echo "$name: $1 served, Cache-Control: $2"
    shift 2
  done

  # The server is up by now; Operations answers this path with 404, which is fine here.
  docker exec "$container" wget -q -O - "http://127.0.0.1:8080/?q=$marker" >/dev/null 2>&1 || true
  if docker logs "$container" 2>&1 | grep -q "$marker"; then
    fail "$name logged a request target"
  fi
  echo "$name: no request target in its log"
}

check shell / no-cache /config/remotes.json no-store
check operations /remoteEntry.js no-store
echo "Both images passed."
