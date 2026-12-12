"""Run inside the console container. No user passwords in source or Compose config."""
import argparse
import getpass
import json
import os
import re
import secrets
import shutil
import sqlite3
import sys
import tarfile
import tempfile
from accounts import ROLES, change, locked_users
from contextlib import closing
from pathlib import Path



STATE = Path(os.getenv("OPS_STATE", "/data/ops"))
USERS = STATE / "users.json"
SECRET = STATE / "secret"
DBS = {"clock.db": Path(os.getenv("CLOCK_DB", "/data/clock/themes.sqlite3")),
       "calendar.db": Path(os.getenv("CALENDAR_DB", "/data/calendar/themes.sqlite3"))}


def account(name, role, password=None, initial=False):
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with locked_users(STATE) as users:
        if not SECRET.exists():
            with SECRET.open("xb") as out:
                out.write(secrets.token_bytes(48))
        if initial and users:
            return
        if role != "remove" and password is None:
            password = os.getenv("OPS_BOOTSTRAP_PASSWORD") or getpass.getpass("Password (12+ characters): ")
        change(users, name, role, password)


def verify(path, expected):
    with closing(sqlite3.connect(path)) as db:
        if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError("damaged database")
        if db.execute("SELECT product FROM catalog").fetchone()[0] != expected:
            raise ValueError("wrong product")


def backup():
    with tempfile.TemporaryDirectory() as tmp, tarfile.open(fileobj=sys.stdout.buffer, mode="w|") as archive:
        for key, path in DBS.items():
            copy = Path(tmp) / key
            with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True)) as src, closing(sqlite3.connect(copy)) as dst:
                src.backup(dst)
            verify(copy, key.split(".")[0]+"mods")
            archive.add(copy, arcname=key)
            copy.unlink()
        for file in (USERS, SECRET):
            archive.add(file, arcname=file.name)


def restore():
    targets = {**DBS, "users.json": USERS, "secret": SECRET}
    if any(path.exists() for path in targets.values()):
        raise ValueError("restore only into empty volumes")
    staged = {}
    try:
        with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as archive:
            for member in archive:
                if member.name not in targets or not member.isfile() or member.name in staged:
                    raise ValueError("unexpected backup entry")
                target = targets[member.name]
                with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as out:
                    staged[member.name] = Path(out.name)
                    shutil.copyfileobj(archive.extractfile(member), out)
        if set(staged) != set(targets):
            raise ValueError("incomplete backup")
        for key in DBS:
            verify(staged[key], key.split(".")[0]+"mods")
        if not json.loads(staged["users.json"].read_text()) or staged["secret"].stat().st_size < 32:
            raise ValueError("invalid account data")
        for key, path in staged.items():
            os.replace(path, targets[key])
    finally:
        for path in staged.values():
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    user = sub.add_parser("user")
    user.add_argument("name")
    user.add_argument("role", choices=[*ROLES, "remove"])
    for command in ("backup", "restore", "init"):
        sub.add_parser(command)
    args = parser.parse_args()
    if args.command == "init":
        account("admin", "admin", initial=True)
    elif args.command == "user":
        account(args.name, args.role)
    elif args.command == "backup":
        backup()
    else:
        restore()
