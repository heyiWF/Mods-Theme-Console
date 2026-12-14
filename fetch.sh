#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p vendor
fetch_backend() {
    path="vendor/$1"
    url="https://github.com/heyiWF/$2-Backend.git"
    ref="$3"
    if [ ! -d "$path/.git" ]; then
        git clone --no-checkout "$url" "$path"
    elif [ -n "$(git -C "$path" status --porcelain)" ]; then
        echo "Local changes in $path; keep them before updating." >&2
        exit 1
    fi
    if ! git -C "$path" cat-file -e "$ref^{commit}" 2>/dev/null; then
        git -C "$path" fetch "$url" "$ref"
    fi
    git -C "$path" checkout --detach "$ref"
    test "$(git -C "$path" rev-parse HEAD)" = "$ref"
}
fetch_backend clockmods ClockMods bdf3e00ceddfa38e1af29687e17c1f1aef0f4812
fetch_backend calendarmods CalendarMods f41ea17fbdd7082c25d5144478177485ca523261
