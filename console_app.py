"""Unified operations UI. Client traffic goes to the two independent read-only APIs."""
import hashlib
import hmac
import io
import json
import os
import secrets
import sqlite3
import threading
import time
from collections import Counter, defaultdict
from contextlib import closing, contextmanager
from datetime import timedelta
from pathlib import Path

from flask import (Flask, abort, flash, g, redirect, render_template, request, send_file,
                   session, url_for)
from fontTools.ttLib import TTFont
from PIL import Image
from werkzeug.security import check_password_hash

from accounts import ROLES, change, locked_users, upgrade_users
from workshop import register_workshop, publish_design

from vendor.clockmods import service as clock
from vendor.calendarmods import service as calendar

SERVICES = {"clockmods": clock, "calendarmods": calendar}
NAMES = {"clockmods": "ClockMods", "calendarmods": "CalendarMods"}
STATES = {"draft": "草稿", "pending": "待审核", "approved": "待上架", "rejected": "已驳回",
          "live": "已上架", "hidden": "已下架"}
ACTIONS = {"save": "保存草稿", "submit": "提交审核", "approve": "通过审核", "reject": "驳回",
           "publish": "上架", "withdraw": "下架", "relist": "重新上架", "discard": "删除草稿"}
TRANSITIONS = {
    "submit": ({"draft", "rejected"}, "pending", "editor"),
    "approve": ({"pending"}, "approved", "reviewer"),
    "reject": ({"pending", "approved"}, "rejected", "reviewer"),
    "publish": ({"approved"}, "published", "reviewer"),
    "discard": ({"draft", "rejected"}, "discarded", "editor"),
}
ROOT = Path(__file__).resolve().parent
# The editor and server render the same catalog. Never translate project data.
MESSAGES = json.loads((ROOT / "static/messages.js").read_text(encoding="utf8").removeprefix("export default "))
LANGUAGES = {"zh-CN": -1, "zh-TW": 0, "en-US": 1}


def language():
    code = request.cookies.get("mods_lang")
    return code if code in LANGUAGES else "zh-CN"


def translate(text):
    index = LANGUAGES[language()]
    if index == -1 or not isinstance(text, str):
        return text
    key = text.strip()
    if key in MESSAGES:
        return text.replace(key, MESSAGES[key][index])
    for pattern in ("素材 {key} 无法解析，请检查格式或尺寸", "请上传 {key} 对应的文件"):
        start, end = pattern.split("{key}")
        if text.startswith(start) and text.endswith(end):
            return translate(pattern).replace("{key}", text[len(start):-len(end)])
    if text.endswith("成功") and text[:-2] in ACTIONS.values():
        return translate(text[:-2]) + (" ✓" if index else "成功")
    if text.endswith(" 参数无效"):
        return translate(text[:-5]) + " · " + translate("参数无效")
    return text


def read_json(raw):
    try:
        return json.loads(raw, object_pairs_hook=clock.unique)
    except (ValueError, TypeError, RecursionError) as exc:
        raise ValueError("请检查 JSON 格式和重复字段") from exc


@contextmanager
def connect(path, write=False):
    with closing(sqlite3.connect(path, timeout=15)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db


def inspect_files(files):
    for key, data in files.items():
        try:
            if key == "image":
                with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
                    if image.width * image.height > 64_000_000:
                        raise ValueError("图片不能超过 6400 万像素")
                    image.verify()
            else:
                with TTFont(io.BytesIO(data)) as font:
                    if not font.getBestCmap():
                        raise ValueError("字体缺少字符映射")
        except Exception as exc:
            raise ValueError(f"素材 {key} 无法解析，请检查格式或尺寸") from exc


def audit(db, action, theme_id, version, note=""):
    db.execute("INSERT INTO moderation(actor,action,theme_id,version,note) VALUES(?,?,?,?,?)",
               (g.user, action, theme_id, version, note))


def record(row, product, state):
    return dict(product=product, state=state, theme=read_json(row["manifest"]), updated=row["updated"],
                number=row["number"], note=row["note"], token=row["token"])


def list_records(db, product):
    drafts = db.execute("""SELECT * FROM drafts WHERE state NOT IN ('published','discarded') AND NOT (state='rejected' AND number IN (SELECT draft FROM submissions))""")
    result = [record(row, product, row["state"]) for row in drafts]
    live = db.execute("""SELECT r.manifest,t.listed,r.published_at AS updated, 0 AS number,
                         '' AS note,r.version AS token FROM themes t JOIN releases r
                         ON r.id=t.id AND r.version=t.version""")
    result.extend(record(row, product, "live" if row["listed"] else "hidden") for row in live)
    return result


def draft(db, number, token=None):
    row = db.execute("SELECT * FROM drafts WHERE number=?", (number,)).fetchone()
    if row is None:
        abort(404)
    if token is not None and str(row["token"]) != token:
        raise ValueError("草稿已被其他人修改，请刷新后再操作")
    return row


def staged_files(db, number):
    return {row["slot"]: row["data"] for row in
            db.execute("SELECT slot,data FROM draft_files WHERE number=?", (number,))}


def release(db, key, version):
    row = db.execute("SELECT * FROM releases WHERE id=? AND version=?", (key, version)).fetchone()
    if row is None:
        abort(404)
    return row


def published_files(db, row):
    return {slot: db.execute("SELECT bytes FROM assets WHERE sha256=?", (meta["sha256"],)).fetchone()[0]
            for slot, meta in read_json(row["assets"]).items()}


def check_version(db, m):
    current = db.execute("SELECT version,renderer FROM themes WHERE id=?", (m["id"],)).fetchone()
    if current and (current["version"] >= m["version"] or current["renderer"] != m["renderer"]):
        raise ValueError("同一主题须保留原模板，版本号必须高于当前线上版本")


def save(db, service):
    m = read_json(request.form["manifest"])
    slots = service.validate(m)
    if m['id'].startswith(('remote.clock.studio.', 'remote.calendar.studio.')):
        raise ValueError('画板作品须由开发者从主题库提交新版本')
    check_version(db, m)
    number = int(request.form.get("number", 0))
    previous = {}
    if number:
        row = draft(db, number, request.form["token"])
        if db.execute("SELECT 1 FROM submissions WHERE draft=?", (number,)).fetchone():
            abort(403)
        if row["state"] not in {"draft", "rejected"}:
            raise ValueError("只有草稿或已驳回版本允许编辑")
        previous = staged_files(db, number)
    elif request.form.get("source"):
        source = release(db, request.form["source"], int(request.form["source_version"]))
        previous = published_files(db, source)
    files = {}
    for key, limit in slots.items():
        upload = request.files.get(key)
        if upload and upload.filename:
            files[key] = upload.stream.read(limit + 1)
        elif key in previous:
            files[key] = previous[key]
        else:
            raise ValueError(f"请上传 {key} 对应的文件")
    if any(file.filename and key not in slots for key, file in request.files.items()):
        raise ValueError("上传的资源与主题声明不一致")
    service.inspect_package(m, files)
    inspect_files(files)
    payload = service.encode(m)
    if number:
        db.execute("""UPDATE drafts SET state='draft', manifest=?, actor=?, token=token+1,
                      updated=CURRENT_TIMESTAMP WHERE number=?""", (payload, g.user, number))
        db.execute("DELETE FROM draft_files WHERE number=?", (number,))
    else:
        number = db.execute("INSERT INTO drafts(manifest,actor) VALUES(?,?)", (payload, g.user)).lastrowid
    db.executemany("INSERT INTO draft_files VALUES(?,?,?)",
                   [(number, key, data) for key, data in files.items()])
    description = request.form.get("description", "").strip()
    if len(description)>500:
        raise ValueError("简介最多 500 字")
    db.execute("INSERT OR REPLACE INTO draft_notes VALUES (?,?)", (number, description))
    audit(db, "save", m["id"], m["version"])
    return number


def moderate(db, service, number, action, token, note):
    if action not in TRANSITIONS:
        abort(404)
    allowed, target, role = TRANSITIONS[action]
    require_role(role)
    row = draft(db, number, token)
    if action in ("submit", "discard") and db.execute("SELECT 1 FROM submissions WHERE draft=?", (number,)).fetchone():
        abort(403)
    if row["state"] not in allowed:
        raise ValueError("流程状态已变化，请刷新后重试")
    if action == "reject" and not note:
        raise ValueError("驳回时请填写原因")
    m = read_json(row["manifest"])
    if action in {"submit", "approve", "publish"}:
        check_version(db, m)
    if action == "publish":
        notes = db.execute("SELECT description FROM draft_notes WHERE number=?", (number,)).fetchone()
        service.publish(db, m, staged_files(db, number), notes[0] if notes else "")
        publish_design(db, number, m)
    if action in {"discard", "publish"}:
        db.execute("DELETE FROM draft_files WHERE number=?", (number,))
    db.execute("""UPDATE drafts SET state=?,note=?,token=token+1,updated=CURRENT_TIMESTAMP
                  WHERE number=?""", (target, note, number))
    audit(db, action, m["id"], m["version"], note)


def require_role(role):
    if g.role not in (role, "admin", "operator"):
        abort(403)


def create_app(state, paths, secure=False):
    state = Path(state)
    upgrade_users(state)
    app = Flask(__name__)
    app.json.ensure_ascii = False
    app.config.update(SECRET_KEY=(state / "secret").read_bytes(), MAX_FORM_MEMORY_SIZE=1024 * 1024, MAX_CONTENT_LENGTH=42 * 1024 * 1024,
                      SESSION_COOKIE_NAME="mods_ops", SESSION_COOKIE_HTTPONLY=True,
                      SESSION_COOKIE_SAMESITE="Strict", SESSION_COOKIE_SECURE=secure,
                      PERMANENT_SESSION_LIFETIME=timedelta(hours=8))
    for product, service in SERVICES.items():
        service.initialize(paths[product])
        with closing(sqlite3.connect(paths[product])) as db:
            db.executescript((ROOT / "ops.sql").read_text(encoding="utf8"))
            db.executescript((ROOT / "studio.sql").read_text(encoding="utf8"))
    attempts = defaultdict(list)
    lock = threading.Lock()

    @app.before_request
    def identify():
        if request.endpoint in ("static", "health"):
            return
        if "csrf" not in session:
            session["csrf"] = secrets.token_urlsafe(32)
        if request.method == "POST" and not hmac.compare_digest(
                request.form.get("csrf", "").encode(), session["csrf"].encode()):
            abort(403)
        users = json.loads((state / "users.json").read_text(encoding="utf8"))
        g.user = session.get("user")
        identity = users.get(g.user)
        g.role = identity["role"] if identity and not identity.get("disabled") and session.get("stamp") == identity["stamp"] else None
        g.users = users
        if request.endpoint != "login" and not g.role:
            return redirect(url_for("login"))
        g.uid = identity.get("uid") if identity else None
        if g.role == "developer" and request.endpoint not in ("home", "login", "logout", "profile") \
                and request.blueprint != "studio":
            abort(403)
        product = (request.view_args or {}).get("product")
        if product and product not in SERVICES:
            abort(404)

    @app.after_request
    def protect(response):
        if response.status_code >= 400 and response.is_json:
            data = response.get_json(silent=True)
            if isinstance(data, dict) and "error" in data:
                data["error"] = translate(data["error"])
                response.set_data(app.json.dumps(data))
        if request.endpoint != "static":
            response.headers["Content-Language"] = language()
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = ("default-src 'self'; script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' blob:; frame-ancestors 'none'; "
            "form-action 'self'; base-uri 'none'; object-src 'none'")
        # Only the offline viewer plays verified files from object URLs.
        if request.endpoint == "static" and request.view_args.get("filename") == "player.html":
            response.headers["Content-Security-Policy"] += "; media-src blob:"
        return response

    @app.context_processor
    def globals_for_pages():
        def labels(items):
            return {key: translate(value) for key, value in items.items()}
        role = g.get("role")
        return dict(names=NAMES, states=labels(STATES), actions=labels(ACTIONS),
                    can_edit=role in ("admin", "operator", "editor"),
                    can_review=role in ("admin", "operator", "reviewer"),
                    roles=labels(ROLES), tr=translate, ui_lang=language())

    @app.errorhandler(400)
    @app.errorhandler(403)
    @app.errorhandler(404)
    @app.errorhandler(405)
    @app.errorhandler(409)
    @app.errorhandler(413)
    @app.errorhandler(429)
    @app.errorhandler(500)
    def problem(error):
        message = {403: "没有访问权限", 404: "找不到页面", 409: "已被其他人修改",
                   413: "文件过大"}.get(error.code, "请求未完成")
        response = error.get_response()
        response.set_data(render_template("problem.html", code=error.code, message=message))
        return response

    @app.get("/health")
    def health():
        for path in paths.values():
            with connect(path) as db:
                db.execute("SELECT revision FROM catalog").fetchone()
        return {"status": "ok"}

    @app.route("/login", methods=["GET", "POST"])
    def login():
        if request.method == "POST":
            name = request.form["username"].strip()
            remote = request.remote_addr
            now = time.monotonic()
            with lock:
                attempts[remote] = [t for t in attempts[remote] if now - t < 60]
                if len(attempts[remote]) >= 10:
                    abort(429)
                attempts[remote].append(now)
            user = g.users.get(name)
            if user and not user.get("disabled") and check_password_hash(user["hash"], request.form["password"]):
                session.clear()
                session.update(user=name, stamp=user["stamp"], csrf=secrets.token_urlsafe(32))
                session.permanent = True
                with lock:
                    attempts.pop(remote, None)
                return redirect(url_for("home"))
            flash("账号或密码不正确", "error")
        return render_template("login.html")

    @app.post("/logout")
    def logout():
        session.clear()
        return redirect(url_for("login"))

    @app.get("/")
    def home():
        if g.role == "developer":
            return redirect(url_for("studio.library"))
        rows, revisions = [], {}
        for product, path in paths.items():
            with connect(path) as db:
                rows.extend(list_records(db, product))
                revisions[product] = db.execute("SELECT revision FROM catalog").fetchone()[0]
        product = request.args.get("product", "")
        status = request.args.get("status", "")
        query = request.args.get("q", "").strip().casefold()
        if product:
            rows = [r for r in rows if r["product"] == product]
        counts = Counter(r["state"] for r in rows)
        rows = [r for r in rows if (not status or r["state"] == status)
                and query in " ".join(r["theme"][k] for k in ("title", "author", "id", "renderer")).casefold()]
        rows.sort(key=lambda row: row["updated"], reverse=True)
        page = max(1, request.args.get("page", 1, type=int))
        return render_template("index.html", rows=rows[(page-1)*18:page*18], counts=counts,
                               total=len(rows), page=page, revisions=revisions, product=product, status=status)

    @app.get("/audit")
    def audit_page():
        entries = []
        for product, path in paths.items():
            with connect(path) as db:
                entries.extend(dict(row, product=product) for row in db.execute(
                    "SELECT * FROM moderation ORDER BY seq DESC LIMIT 200"))
        entries.sort(key=lambda entry: entry["seq"], reverse=True)
        entries.sort(key=lambda entry: entry["created"], reverse=True)
        return render_template("audit.html", entries=entries[:200])

    @app.route("/fonts", methods=["GET", "POST"])
    def font_shop():
        if g.role not in ("admin","operator"):
            abort(403)
        if request.method == "POST":
            product = request.form["product"]
            if product not in SERVICES:
                abort(404)
            service = SERVICES[product]
            action = request.form["action"]
            try:
                if action == "publish":
                    if request.form.get("rights") != "yes":
                        raise ValueError("请核实字体的再分发授权")
                    data = request.files["file"].read(16*1024*1024+1)
                    if len(data)>16*1024*1024:
                        raise ValueError("单个字体不能超过 16 MiB")
                    inspect_files({"font.store": data})
                    with connect(paths[product], True) as db:
                        digest = service.publish_font(db, data, request.form["title"],
                                                      request.form["author"], request.form["license"])
                        audit(db, action, "font."+digest, 1, request.form["title"])
                elif action in ("withdraw", "relist"):
                    with connect(paths[product], True) as db:
                        digest, revision = request.form["digest"], int(request.form["revision"])
                        service.font_visibility(db, digest, action=="relist", revision)
                        audit(db, action, "font."+digest, revision+1)
                else:
                    abort(400)
                flash("已更新字体商店","success")
            except ValueError as error:
                flash(str(error),"error")
            return redirect(url_for("font_shop"))
        rows = []
        for product, path in paths.items():
            with connect(path) as db:
                rows.extend(dict(item, product=product) for item in SERVICES[product].font_items(db, True))
        return render_template("font_shop.html", rows=rows)

    @app.get("/<product>/edit")
    def editor(product):
        require_role("editor")
        number = request.args.get("number", 0, type=int)
        source = request.args.get("source", "")
        version = request.args.get("version", 0, type=int)
        token, slots, m = 0, [], None
        with connect(paths[product]) as db:
            if number:
                row = draft(db, number)
                if db.execute("SELECT 1 FROM submissions WHERE draft=?", (number,)).fetchone():
                    abort(403)
                if row["state"] not in ("draft", "rejected"):
                    abort(409)
                token, m = row["token"], read_json(row["manifest"])
                slots = [r[0] for r in db.execute("SELECT slot FROM draft_files WHERE number=?", (number,))]
            elif source:
                row = release(db, source, version)
                m = read_json(row["manifest"])
                slots = list(read_json(row["assets"]))
                m["version"] = db.execute("SELECT version FROM themes WHERE id=?", (source,)).fetchone()[0] + 1
            notes = db.execute("SELECT description FROM draft_notes WHERE number=?", (number,)).fetchone() if number else db.execute(
                "SELECT description FROM release_notes WHERE id=? AND version=?", (source, version)).fetchone()
        return render_template("editor.html", description=notes[0] if notes else "", product=product, number=number, token=token, theme=m,
                               slots=slots, source=source, source_version=version)

    @app.post("/<product>/save")
    def save_page(product):
        require_role("editor")
        try:
            with connect(paths[product], True) as db:
                number = save(db, SERVICES[product])
            return {"url": url_for("detail", product=product, number=number)}
        except (ValueError, TypeError, KeyError, OverflowError, sqlite3.IntegrityError) as exc:
            return {"error": str(exc)}, 400

    @app.get("/<product>/draft/<int:number>")
    def detail(product, number):
        with connect(paths[product]) as db:
            row = draft(db, number)
            m = read_json(row["manifest"])
            files = staged_files(db, number)
            slots = {key: dict(sha256=hashlib.sha256(data).hexdigest(), size=len(data))
                     for key, data in files.items()}
            previous = db.execute("SELECT manifest FROM releases WHERE id=? ORDER BY version DESC LIMIT 1",
                                  (m["id"],)).fetchone()
            design = db.execute("SELECT document FROM submissions WHERE draft=?", (number,)).fetchone()
            notes = db.execute("SELECT description FROM draft_notes WHERE number=?", (number,)).fetchone()
            description = read_json(design[0]).get("description","") if design else notes[0] if notes else ""
            return render_template("detail.html", description=description, product=product, theme=m, row=row, slots=slots, design=bool(design),
                                   previews=bool(design and read_json(design[0]).get("previews")),
                                   previous=read_json(previous[0]) if previous else None)

    @app.get("/<product>/draft/<int:number>/image")
    def preview(product, number):
        with connect(paths[product]) as db:
            data = db.execute("SELECT data FROM draft_files WHERE number=? AND slot='image'", (number,)).fetchone()
            if data is None:
                abort(404)
            return send_file(io.BytesIO(data[0]), mimetype=Image.open(io.BytesIO(data[0])).get_format_mimetype())

    @app.post("/<product>/draft/<int:number>/<action>")
    def transition(product, number, action):
        try:
            with connect(paths[product], True) as db:
                moderate(db, SERVICES[product], number, action, request.form["token"], request.form.get("note", "").strip()[:500])
            flash(ACTIONS[action] + "成功")
        except ValueError as exc:
            flash(str(exc), "error")
            return redirect(url_for("detail", product=product, number=number))
        return redirect(url_for("home"))

    @app.get("/<product>/history/<key>")
    def history(product, key):
        with connect(paths[product]) as db:
            records = db.execute("SELECT * FROM releases WHERE id=? ORDER BY version DESC", (key,)).fetchall()
            if not records:
                abort(404)
            boards = dict(db.execute("""SELECT r.version,s.draft FROM releases r JOIN drafts d ON d.manifest=r.manifest
                                      JOIN submissions s ON s.draft=d.number WHERE r.id=? AND d.state='published'""", (key,)))
            return render_template("history.html", product=product, key=key, boards=boards,
                                   versions=[(read_json(r["manifest"]), r["published_at"], read_json(r["assets"])) for r in records])

    @app.post("/<product>/visibility/<key>/<action>")
    def visibility(product, key, action):
        require_role("reviewer")
        if action not in ("withdraw", "relist"):
            abort(404)
        try:
            with connect(paths[product], True) as db:
                row = db.execute("SELECT version FROM themes WHERE id=?", (key,)).fetchone()
                if not row or str(row["version"]) != request.form["token"]:
                    raise ValueError("线上版本已变更，请重新确认")
                SERVICES[product].visibility(db, key, action == "relist")
                audit(db, action, key, row["version"])
            flash(ACTIONS[action] + "成功")
        except ValueError as exc:
            flash(str(exc), "error")
        return redirect(url_for("home"))
    @app.route("/users", methods=["GET", "POST"])
    def users():
        if g.role != "admin":
            abort(403)
        if request.method == "POST":
            action, name = request.form["action"], request.form["username"].strip()
            if action not in {"create", "edit", "remove"}:
                abort(400)
            try:
                with locked_users(state) as records:
                    if records.get(g.user, {}).get("stamp") != session["stamp"]:
                        abort(403)
                    if name == g.user:
                        raise ValueError("请从个人设置修改自己的信息")
                    change(records, name, request.form.get("role"), request.form.get("password"),
                           display=request.form.get("display", "").strip(), action=action,
                           disabled=request.form.get("disabled") == "on", stamp=request.form.get("stamp"))
                flash("账号已更新")
            except ValueError as exc:
                flash(str(exc), "error")
            return redirect(url_for("users"))
        return render_template("users.html")

    @app.route("/profile", methods=["GET", "POST"])
    def profile():
        if request.method == "POST":
            try:
                with locked_users(state) as records:
                    entry = records.get(g.user)
                    if not entry or not check_password_hash(entry["hash"], request.form["current"]):
                        raise ValueError("原密码不正确")
                    if not request.form["password"]:
                        raise ValueError("请输入新密码")
                    change(records, g.user, g.role, request.form["password"], action="edit",
                           stamp=session["stamp"], display=request.form["display"].strip())
                    stamp = records[g.user]["stamp"]
                session.update(stamp=stamp, csrf=secrets.token_urlsafe(32))
                flash("已保存，其他会话已退出")
            except ValueError as exc:
                flash(str(exc), "error")
            return redirect(url_for("profile"))
        return render_template("profile.html")

    @app.get("/stats")
    def statistics():
        if g.role not in ("admin", "operator"):
            abort(403)
        totals = []
        for product, path in paths.items():
            with connect(path) as db:
                counts = Counter(r["state"] for r in list_records(db, product))
                activity = dict(db.execute("SELECT action,count(*) FROM moderation GROUP BY action"))
                days = list(db.execute("""SELECT date(created) day,count(*) total FROM moderation
                                       WHERE created>=date('now','-29 days') GROUP BY day ORDER BY day DESC"""))
                totals.append((product, counts, activity, days))
        return render_template("statistics.html", totals=totals)

    register_workshop(app, paths, connect, SERVICES, inspect_files, audit, check_version)
    return app


if __name__ == "__main__":
    from waitress import serve
    serve(create_app(os.getenv("OPS_STATE", "/data/ops"),
                     {"clockmods": os.getenv("CLOCK_DB", "/data/clock/themes.sqlite3"),
                      "calendarmods": os.getenv("CALENDAR_DB", "/data/calendar/themes.sqlite3")},
                     secure=os.getenv("COOKIE_SECURE", "0") == "1"),
          host=os.getenv("BIND", "127.0.0.1"), port=8780, max_request_body_size=43*1024*1024,
          expose_tracebacks=False, threads=4)
