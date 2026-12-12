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
fetch_backend clockmods ClockMods 6d0e6bec4a594633e5f11b562aeea5457d74e430
fetch_backend calendarmods CalendarMods e2aea98cd29188d20bc28cdbd11e2ca0bf786223
