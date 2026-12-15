"""Bounded autosave log. Callers authorize, check the revision and validate inside one SQLite transaction."""
import hashlib
import json
import zlib

FORMAT = b"MS1\0"
MAX_PATCH = 96 * 1024
MAX_CHAIN = 16
INVALID = "无效的增量更新，请重新打开作品"
DAMAGED = "草稿完整性检查失败，请从备份恢复"


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def checkpoint(doc):
    return FORMAT + zlib.compress(encoded(doc), 6)


def apply(doc, operations):
    """Operations are [path, value] or [path] for an object property deletion.
    Arrays have stable indices within a patch. Structural edits replace the array.
    """
    if not isinstance(operations, list) or len(operations) > 1024:
        raise ValueError(INVALID)
    for op in operations:
        if not isinstance(op, list) or len(op) not in (1, 2):
            raise ValueError(INVALID)
        path = op[0]
        if not isinstance(path, list) or not 1 <= len(path) <= 9:
            raise ValueError(INVALID)
        parent = doc
        for i, key in enumerate(path):
            mapping = isinstance(parent, dict) and isinstance(key, str) and key not in (
                "__proto__", "constructor", "prototype")
            if not mapping and not (isinstance(parent, list) and type(key) is int and 0 <= key < len(parent)):
                raise ValueError(INVALID)
            if i < len(path) - 1:
                if mapping and key not in parent:
                    raise ValueError(INVALID)
                parent = parent[key]
            elif len(op) == 2:
                parent[key] = op[1]
            elif mapping and key in parent:
                del parent[key]
            else:
                raise ValueError(INVALID)
    return doc


def base_for(db, project):
    # Keep large blobs out of the hot row whose title and revision change on every save.
    if project["body"] == FORMAT:
        row = db.execute("SELECT checkpoint FROM draft_base WHERE project=?", (project["id"],)).fetchone()
        if not row:
            raise ValueError(DAMAGED)
        return row[0]
    return project["body"]


def load(db, project):
    base = base_for(db, project)
    if not isinstance(base, bytes) or not base.startswith(FORMAT):
        return json.loads(base)  # legacy JSON and newly created template references
    try:
        doc = json.loads(zlib.decompress(base[len(FORMAT):]))
        for row in db.execute("SELECT patch FROM draft_delta WHERE project=? ORDER BY rev", (project["id"],)):
            apply(doc, json.loads(zlib.decompress(row[0])))
        tip = db.execute("SELECT digest FROM draft_tip WHERE project=?", (project["id"],)).fetchone()
        if not tip or tip[0] != hashlib.sha256(encoded(doc)).digest():
            raise ValueError(DAMAGED)
        return doc
    except (ValueError, TypeError, zlib.error) as exc:
        raise ValueError(DAMAGED) from exc


def write(db, project, title, doc, operations=None):
    key, rev = project["id"], project["rev"] + 1
    if operations == [] and project["body"] == FORMAT:
        db.execute("UPDATE projects SET title=?,rev=?,updated=CURRENT_TIMESTAMP WHERE id=?", (title, rev, key))
        return {"rev": rev, "stored": "metadata"}
    raw = encoded(doc)
    delta = zlib.compress(encoded(operations), 4) if operations else None
    count, size = db.execute("SELECT count(*),coalesce(sum(length(patch)),0) FROM draft_delta WHERE project=?",
                             (key,)).fetchone()
    base = base_for(db, project)
    # A small fixed log, including database row overhead. Never grow history indefinitely.
    if (delta and isinstance(base, bytes) and base.startswith(FORMAT) and count < MAX_CHAIN
            and size + len(delta) + 32 * (count + 1) < len(base)):
        db.execute("INSERT INTO draft_delta VALUES (?,?,?)", (key, rev, delta))
        mode = "delta"
    else:
        db.execute("INSERT OR REPLACE INTO draft_base VALUES (?,?)", (key, FORMAT + zlib.compress(raw, 6)))
        if project["body"] != FORMAT:
            db.execute("UPDATE projects SET body=? WHERE id=?", (FORMAT, key))
        db.execute("DELETE FROM draft_delta WHERE project=?", (key,))
        mode = "checkpoint"
    db.execute("INSERT OR REPLACE INTO draft_tip VALUES (?,?)", (key, hashlib.sha256(raw).digest()))
    db.execute("UPDATE projects SET title=?,rev=?,updated=CURRENT_TIMESTAMP WHERE id=?", (title, rev, key))
    return {"rev": rev, "stored": mode}
