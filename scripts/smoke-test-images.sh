#!/bin/sh
# Builds the Shell, Operations and Management images and checks each one under the hardening HookFerry-Backend's Compose file
# applies: user 101, a read-only root with a small /tmp in memory, no capabilities, no new privileges and a 64 MiB
# memory limit. Pushes nothing. Run from the repository root: sh scripts/smoke-test-images.sh
#
# Every run has its own ID and removes only what it created itself, so a concurrent run, or a container or image of
# the same name made by anything else, is never touched:
# - Containers are named hookferry-smoke-<app>-<run ID> and removed by the IDs this run created.
# - IMAGE_TAG unset: the images are tagged smoke-<run ID>, and removed at the end if the tag still names this run's
#   build.
# - IMAGE_TAG=<tag>: the images are tagged hookferry-shell:<tag>, hookferry-operations:<tag> and
#   hookferry-management-ui:<tag> and kept if all pass, for example IMAGE_TAG=local for HookFerry-Backend's Compose
#   file. A run that fails removes the images it built. (hookferry-management is the backend's Management service.)
# Either way, the run stops before building anything if one of its tags already exists: it never replaces one.
set -eu

run_id="$(date +%s)-$$"
tag="${IMAGE_TAG:-smoke-$run_id}"
# A query value that must never appear in a container's log.
marker="smoke-log-marker-$run_id"

# What this run created: container IDs, and "<image reference>=<image ID>" pairs.
created_containers=""
created_images=""

cleanup() {
  status=$?
  for id in $created_containers; do
    docker rm -f "$id" >/dev/null 2>&1 || echo "warning: could not remove container $id" >&2
  done
  if [ -z "${IMAGE_TAG:-}" ] || [ "$status" -ne 0 ]; then
    for entry in $created_images; do
      ref=${entry%%=*}
      id=${entry#*=}
      if [ "$(docker image inspect --format '{{.Id}}' "$ref" 2>/dev/null || true)" = "$id" ]; then
        docker image rm "$ref" >/dev/null 2>&1 || echo "warning: could not remove image $ref" >&2
      fi
    done
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# image_name <app>: the image's name. Management's UI is hookferry-management-ui: HookFerry-Backend's Management
# service is already hookferry-management.
image_name() {
  case $1 in
    management) echo hookferry-management-ui ;;
    *) echo "hookferry-$1" ;;
  esac
}

for app in shell operations management; do
  name=$(image_name "$app")
  if docker image inspect "$name:$tag" >/dev/null 2>&1; then
    fail "$name:$tag already exists; remove it or choose another IMAGE_TAG"
  fi
done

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
  image="$(image_name "$name"):$tag"
  docker build --tag "$image" --file "apps/$name/Dockerfile" .
  created_images="$created_images $image=$(docker image inspect --format '{{.Id}}' "$image")"

  # Created first, then started: a container counts as this run's only once it exists.
  container=$(docker create --name "hookferry-smoke-$name-$run_id" --user 101:101 --read-only --tmpfs /tmp:size=8m \
    --cap-drop ALL --security-opt no-new-privileges:true --memory 64m "$image")
  created_containers="$created_containers $container"
  docker start "$container" >/dev/null

  [ "$(docker exec "$container" id -u)" = 101 ] || fail "$name does not run as user 101"
  while [ $# -ge 2 ]; do
    fetch "$container" "$1" | grep -qi "cache-control: $2" || fail "$name: $1 is not served with Cache-Control: $2"
    echo "$name: $1 served, Cache-Control: $2"
    shift 2
  done

  # The server is up by now; a remote answers this path with 404, which is fine here.
  docker exec "$container" wget -q -O - "http://127.0.0.1:8080/?q=$marker" >/dev/null 2>&1 || true
  if docker logs "$container" 2>&1 | grep -q "$marker"; then
    fail "$name logged a request target"
  fi
  echo "$name: no request target in its log"
}

check shell / no-cache /config/remotes.json no-store
check operations /remoteEntry.js no-store
check management /remoteEntry.js no-store
echo "All three images passed."
