#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 022
build_stack() {
    sh fetch.sh
    docker compose config -q
    docker compose build
}
ops() {
    docker compose run --rm --no-deps console python manage.py "$@"
}
backup_stack() (
    umask 077
    mkdir -p backups
    dest="backups/themes-$(date -u +%Y%m%dT%H%M%SZ)-$$.tar"
    docker compose exec -T console python manage.py backup > "$dest.part"
    tar -tf "$dest.part" >/dev/null
    mv "$dest.part" "$dest"
    echo "Backup: $dest"
)
case "${1:-up}" in
  up)
    build_stack
    if [ -n "${OPS_BOOTSTRAP_PASSWORD:-}" ]; then
        docker compose run -T --rm --no-deps -e OPS_BOOTSTRAP_PASSWORD console python manage.py init
    else
        ops init
    fi
    docker compose up -d --wait
    docker compose ps ;;
  status) docker compose ps ;;
  logs) docker compose logs --tail=120 ;;
  user) shift; ops user "$@" ;;
  stop) docker compose down ;;
  backup) backup_stack ;;
  upgrade)
    backup_stack
    git rev-parse HEAD
    git pull --ff-only
    exec sh deploy.sh up ;;
  restore)
    test -s "${2:?Pass a backup tar file}"
    if [ -n "$(docker compose ps -q)" ]; then echo "Stop the stack and select fresh volume names first." >&2; exit 1; fi
    build_stack
    docker compose run -T --rm --no-deps console python manage.py restore < "$2"
    echo "Restored. Run sh deploy.sh up to start." ;;
  *) echo "usage: sh deploy.sh [up|status|logs|user NAME ROLE|backup|stop|upgrade|restore FILE]" >&2; exit 2 ;;
esac
