"""Stable user IDs keep project ownership independent from names and active sessions."""
import fcntl
import json
import os
import re
import secrets
import tempfile
from contextlib import contextmanager

from werkzeug.security import generate_password_hash

ROLES = {"admin": "管理员", "operator": "运营人员", "developer": "开发者",
         "editor": "运营编辑（旧）", "reviewer": "审核发布（旧）"}


@contextmanager
def locked_users(state):
    with (state / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        file = state / "users.json"
        users = json.loads(file.read_text(encoding="utf8")) if file.exists() else {}
        before = json.dumps(users)
        yield users
        if json.dumps(users) != before:
            if not any(u["role"] == "admin" and not u.get("disabled") for u in users.values()):
                raise ValueError("至少保留一名启用的管理员")
            with tempfile.NamedTemporaryFile("w", dir=state, delete=False) as out:
                json.dump(users, out)
                out.flush()
                os.fsync(out.fileno())
            os.replace(out.name, file)


def upgrade_users(state):
    with locked_users(state) as users:
        for user in users.values():
            if "uid" not in user:
                user["uid"] = secrets.token_hex(16)


def change(users, name, role, password=None, *, action="upsert", display="", disabled=False, stamp=None):
    if not re.fullmatch(r"[a-zA-Z0-9._-]{2,32}", name):
        raise ValueError("账号需为 2–32 位英文字母、数字、点、短横线或下划线")
    old = users.get(name)
    if action == "create" and old:
        raise ValueError("该账号已存在")
    if action not in ("create", "upsert") and (not old or old["stamp"] != stamp):
        raise ValueError("账号信息已变更，请刷新重试")
    if action == "remove" or (action == "upsert" and role == "remove"):
        if not old:
            raise ValueError("未找到账户")
        del users[name]
        return
    if role not in ROLES or len(display) > 48:
        raise ValueError("请检查角色和显示名称")
    entry = dict(old or {})
    if password or not old or action == "upsert":
        if not password or not 12 <= len(password) <= 256:
            raise ValueError("密码需为 12–256 个字符")
        entry["hash"] = generate_password_hash(password)
    entry.setdefault("uid", secrets.token_hex(16))
    entry.update(role=role, stamp=secrets.token_hex(16), disabled=disabled,
                 display=display or (old or {}).get("display") or name)
    users[name] = entry
