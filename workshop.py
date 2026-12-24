"""Account-scoped design documents and immutable submissions. No developer-supplied code."""
import base64
import hashlib
import io
import json
import math
import re
import secrets

import snapshots
from urllib.parse import urlsplit
from pathlib import Path

from flask import Blueprint, abort, g, redirect, render_template, request, send_file, url_for
from PIL import Image

KINDS = {"clock": "时钟", "calendar": "日历", "pro": "日历 Pro"}
STATUS = {"draft": "草稿", "shared": "已共享", "pending": "已提交", "adopted": "已采纳", "rejected": "已驳回"}
SHAPES = set("rect ellipse line polygon star triangle heart diamond arrow arc ring cross tag bubble wave path".split())
SURFACE_SHAPES = (SHAPES - {"line", "arc", "ring", "path"}) | {"motif"}
ELEMENTS = SHAPES | set("weather control status text field analog month week agenda image video progress motif material".split())
MEDIA_LIMIT = 80 * 1024 * 1024
LAYER_KEYS = set("""id kind name x y w h rotation opacity fill stroke strokeWidth radius gradient angle
    locked hidden text field format size weight font align italic spacing lines shadow blur anchorX anchorY
    points stops sides start sweep asset fit flipX flipY seconds weekStart accent lineHeight wrap
    effect backdrop tint vibrancy rim bend thickness light optics dispersion fresnel depth magnify
    acrylicColor autoLuminosity noise luminosity refIndex specular sharpness innerShade edgeCurve
    runs role overflow motion speed pause gap
    component variant ink onColor icon state value index bind""".split())

# The renderer and the server share a data-only list of bounds, choices and defaults.
SPEC = json.loads((Path(__file__).parent / "static" / "element-spec.js").read_text(
    encoding="utf-8").removeprefix("export default "))
EXTRA = {key for group in SPEC.values() for key in group}
LAYER_KEYS.update(EXTRA)
INTERACTION = json.loads((Path(__file__).parent / "static" / "interaction-spec.js").read_text(
    encoding="utf-8").removeprefix("export default "))
STYLE = json.loads((Path(__file__).parent / "static" / "style-spec.js").read_text(
    encoding="utf-8").removeprefix("export default "))
CONTROL = {"control","action","target","message","headline","confirm","initial","url"}
WEATHER = {"weatherSource","forecastIndex"}
LAYER_KEYS.update(CONTROL | WEATHER | {"bindings","dateGroup"})
LAYOUT = {"width","height","dpi","mode","background","accent","layers"}


def validate_element(layer):
    kind = layer["kind"]
    rules = {**(SPEC["month week"] if kind in ("month", "week") else {}), **SPEC.get(kind, {})}
    for key in EXTRA.intersection(layer):
        require(key in rules, "图层不支持此属性")
        value = layer[key]
        label, field, limit, *_ = rules[key]
        if field == "bool":
            ok = type(value) is bool
        elif field == "color":
            ok = color(value)
        elif field == "text":
            ok = isinstance(value, str) and len(value.encode("utf-16-le")) <= limit * 2
        elif isinstance(field, dict):
            ok = isinstance(value, str) and value in field
        else:
            ok = number(value, field, limit)
            if key in ("petals","interval","segments","agendaRows"):
                ok = ok and type(value) is int
        require(ok, label+" 参数无效")
    if "weekStart" in layer:
        require(type(layer["weekStart"]) is int and layer["weekStart"] in (0,1,6))


MATERIAL = set("button fab chip badge switch check radio slider meter spinner tabs nav card list input banner".split())
ICONS = set("none add check time date bell search settings right play pause heart sun moon star menu".split())
STARTERS = {"clock": ("aurora","mono","sunrise"), "calendar": ("iris","horizon","paper"),
            "pro": ("solstice","lagoon","orchid")}
EFFECTS = {"backdrop":(0,64), "vibrancy":(0,240), "rim":(0,100), "bend":(0,48),
           "thickness":(1,80), "light":(-180,180), "tint":(0,100)}


OPTICS = {"dispersion": (0, 100), "fresnel": (0, 100), "depth": (0, 100), "magnify": (100, 135),
          "refIndex": (100, 300), "specular": (0, 200), "sharpness": (1, 64),
          "innerShade": (0, 100), "edgeCurve": (25, 300)}


def validate_style(layer):
    if "stops" in layer:
        stops = layer["stops"]
        require("gradient" in layer and isinstance(stops, list) and len(stops) <= 14, "最多 16 个渐变色标")
        last = 0
        for stop in stops:
            require(isinstance(stop, dict) and set(stop) == {"at", "color"} and color(stop["color"])
                    and type(stop["at"]) is int and last < stop["at"] < 100, "渐变色标无效")
            last = stop["at"]
    if {"acrylicColor", "autoLuminosity", "noise", "luminosity"} & layer.keys():
        require(layer.get("effect") == "acrylic" and color(layer.get("acrylicColor", "#f3f3f3"))
                and type(layer.get("autoLuminosity", True)) is bool
                and number(layer.get("noise", 2), 0, 20) and number(layer.get("luminosity", 72), 0, 100),
                "亚克力参数无效")
    if "optics" in layer or OPTICS.keys() & layer.keys():
        require(layer.get("effect") == "liquid" and type(layer.get("optics")) is int
                and layer["optics"] == 2, "不支持的折射模型")
        for prop, bounds in OPTICS.items():
            if prop in layer:
                require(number(layer[prop], *bounds), "折射参数超出范围")
    if "effect" in layer or any(key in layer for key in EFFECTS):
        require(layer["kind"] in SURFACE_SHAPES, "仅封闭填充形状可使用背景材质")
        require(layer.get("effect") in ("none","blur","frost","liquid","acrylic"),"不支持的材质")
        for prop, (lo,hi) in EFFECTS.items():
            if prop in layer:
                require(number(layer[prop],lo,hi), "材质参数超出范围")
    if layer["kind"]=="material":
        require(layer["component"] in MATERIAL, "不支持的 Material 组件")
        require(layer.get("variant","filled") in ("filled","outlined","text"))
        require(layer.get("icon","none") in ICONS)
        if "bind" in layer:
            require(layer["component"] in ("meter", "spinner", "slider"))
            require(layer["bind"] in ("manual", "day", "hour", "minute", "month"))
        require(type(layer.get("state",False)) is bool)
        require(number(layer.get("value",0),0,100))
        require(type(layer.get("index",0)) is int and 0<=layer.get("index",0)<=4)
        require(all(color(layer[key]) for key in ("ink","onColor","accent","fill") if key in layer))
    else:
        require(not {"component","variant","ink","onColor","icon","state","value","index","bind"}.intersection(layer))


def require(condition, message="请检查画板参数"):
    if not condition:
        raise ValueError(message)


def number(value, lo, hi):
    return type(value) in (int, float) and lo <= value <= hi and math.isfinite(value)


def color(s):
    return isinstance(s, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", s)


FAMILIES = {"sans-serif", "serif", "monospace", "Arial", "Georgia", "Verdana",
            "Courier New", "Microsoft YaHei", "SimSun", "KaiTi"}


def valid_font(value):
    return isinstance(value, str) and (value in FAMILIES or re.fullmatch("[a-f0-9]{64}", value))


def layer_fonts(layer):
    return [row["font"] for row in [layer, *layer.get("runs", [])] if row.get("font")]


def validate_text(layer):
    props = {"runs", "role", "overflow", "motion", "speed", "pause", "gap"}
    if not props.intersection(layer):
        return
    require(layer["kind"] in ("text", "field"))
    require(layer.get("role","auto") in ("auto","time","date","supporting"))
    require(layer.get("motion","inherit") in ("inherit","none","fade","slide_up","slide_down",
                                             "slide_right","scale","flip","scan"))
    require(layer.get("overflow","auto") in ("auto","marquee","wrap","shrink","ellipsis"))
    for key, lo, hi in (("speed",10,120),("pause",0,5000),("gap",8,96)):
        if key in layer:
            require(number(layer[key],lo,hi))
    runs = layer.get("runs", [])
    require(isinstance(runs,list) and len(runs)<=256, "每个文本框最多 256 段样式")
    source = layer.get("text" if layer["kind"]=="text" else "format", "")
    require(isinstance(source,str))
    # Browser selection offsets count UTF-16 code units. Reject split surrogate pairs.
    boundary, offset = {0}, 0
    for char in source:
        offset += 2 if ord(char)>65535 else 1
        boundary.add(offset)
    end = 0
    for run in runs:
        require(isinstance(run,dict) and set(run)<={"from","to","size","font","weight","italic","fill"})
        a,b = run["from"],run["to"]
        require(type(a) is int and type(b) is int and end<=a<b and a in boundary and b in boundary,
                "文字样式范围无效或重叠")
        require("font" not in run or valid_font(run["font"]))
        require("fill" not in run or color(run["fill"]))
        require("italic" not in run or type(run["italic"]) is bool)
        require("size" not in run or number(run["size"],1,1200))
        require("weight" not in run or type(run["weight"]) is int and 100<=run["weight"]<=900)
        end = b


def layers_of(doc):
    for page in [doc, *doc.get("pages", [])]:
        yield from page["layers"]
        if "landscape" in page:
            yield from page["landscape"]["layers"]


def references(doc):
    return {v for layer in layers_of(doc) for v in (layer.get("asset"), *layer_fonts(layer))
            if v and re.fullmatch("[a-f0-9]{64}", v)}


def web_address(raw):
    if (not isinstance(raw, str) or len(raw.encode("utf-16-le")) > 4096 or
            re.search(r"[\s\\\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]", raw)):
        return False
    try:
        url = urlsplit(raw)
        return (url.scheme in ("http","https") and bool(url.hostname) and "@" not in url.netloc
                and url.port != 0 and "%" not in url.netloc and not re.search('[<>"^|]', url.netloc))
    except ValueError:
        return False


def validate_bindings(layer, bindings):
    table = layer.get("bindings", {})
    require(isinstance(table, dict))
    if not table:
        return
    rules = {}
    for spec in (STYLE, SPEC):
        for group, props in spec.items():
            if group == "*" or layer["kind"] in group.split():
                rules.update(props)
    for prop, item in table.items():
        require(prop in rules and prop != "motif", "此属性不可绑定")
        require(isinstance(item, dict) and set(item) == {"id","label"})
        key, label = item["id"], item["label"]
        require(isinstance(key, str) and re.fullmatch("[a-zA-Z0-9_-]{1,48}", key))
        require(isinstance(label, str) and label.strip() and len(label.encode("utf-16-le")) <= 96)
        setting = (prop, label, rules[prop])
        require(bindings.setdefault(key, setting) == setting, "共用设置的属性和名称必须一致")
        require(len(bindings) <= 64, "最多 64 项主题设置")


def validate(doc):
    require(isinstance(doc, dict))
    pages = doc.get("pages", [])
    require(isinstance(pages, list) and len(pages) <= 15, "最多 16 个页面")
    require(len(snapshots.encoded(doc)) <= 512 * 1024, "画板描述超过 512 KiB")
    main = {k:v for k,v in doc.items() if k not in ("pages","landscape")}
    validate_layout(main, doc)
    ids = {"home"}
    for page in pages:
        require(isinstance(page, dict) and set(page) - {"id","name","landscape"} == LAYOUT)
        require(isinstance(page.get("id"),str) and re.fullmatch("[a-zA-Z0-9_-]{1,48}",page["id"])
                and page["id"] not in ids and isinstance(page.get("name"),str) and 1<=len(page["name"])<=48)
        ids.add(page["id"])
        validate_layout({**main, **{k:page[k] for k in LAYOUT}}, page)
    bindings = {}
    for layer in layers_of(doc):
        validate_bindings(layer, bindings)
        if "target" in layer:
            require(layer["target"] in ids, "目标页面不存在")


def validate_layout(main, doc):
    validate_board(main)
    if "landscape" in doc:
        wide = doc["landscape"]
        require(isinstance(wide, dict) and set(wide) == {
            "width", "height", "dpi", "mode", "background", "accent", "layers"})
        validate_board({**main, **wide})
        require(main["width"] < main["height"] and wide["width"] > wide["height"], "请检查横竖画板方向")


def validate_board(doc):
    require(isinstance(doc, dict) and set(doc) <= {"schema", "width", "height", "dpi", "background",
            "accent", "layers", "mode", "renderer", "locale", "grid","description"})
    require(isinstance(doc.get("description",""),str) and len(doc.get("description","")) <= 500, "简介最多 500 字")
    require(isinstance(doc.get("renderer",""),str) and len(doc.get("renderer",""))<=50)
    require(all(type(doc[k]) is int for k in ("width","height","dpi")))
    require(type(doc["schema"]) is int and doc["schema"] == 1 and color(doc["background"]) and color(doc["accent"]))
    require(all(number(doc[k], 100, 8192) for k in ("width", "height")) and number(doc["dpi"], 72, 960))
    require(doc["width"] * doc["height"] <= 20_000_000, "画板不能超过 2000 万像素")
    require(doc.get("mode") in ("fit", "cover", "stretch", "adaptive"))
    require(doc.get("locale") in ("zh-CN", "en-US", "zh-TW", "ja-JP", "ko-KR"))
    require(isinstance(doc["layers"], list) and len(doc["layers"]) <= 160, "最多 160 个图层")
    seen = set()
    for layer in doc["layers"]:
        require(isinstance(layer, dict) and set(layer) <= LAYER_KEYS)
        require(layer["kind"] in ELEMENTS and re.fullmatch("[a-zA-Z0-9_-]{1,48}", layer["id"]))
        require(layer["id"] not in seen, "重复的图层编号")
        seen.add(layer["id"])
        if "dateGroup" in layer:
            require(layer["kind"] in ("month","week","agenda","field") or
                    (layer["kind"] == "control" and layer.get("action") in ("pickDate","today","addEvent","manageEvents")))
            require(isinstance(layer["dateGroup"], str) and re.fullmatch("[a-zA-Z0-9_-]{1,32}", layer["dateGroup"]))
        if layer["kind"] == "control":
            require(layer.get("control") in INTERACTION["controls"] and layer.get("action") in INTERACTION["actions"])
            require(type(layer.get("initial",0)) is int and 0<=layer.get("initial",0)<=(100 if layer["control"]=="slider" else 1))
            for key, limit in (("text",80),("message",200),("headline",80),("confirm",32)):
                require(isinstance(layer.get(key,""),str) and len(layer.get(key,"")) <= limit)
            if layer["action"] == "url":
                require(web_address(layer.get("url")), "请输入有效的 HTTP 或 HTTPS 网址")
            else:
                require("url" not in layer)
            if layer["action"] in ("open","replace"):
                require(isinstance(layer.get("target"),str))
            elif "target" in layer:
                require(layer["action"]=="dialog" and isinstance(layer["target"],str))
        else:
            require(not CONTROL.intersection(layer))
        if layer["kind"] == "weather":
            source = layer.get("weatherSource")
            require(source in INTERACTION["sources"] and type(layer.get("forecastIndex")) is int
                    and 1<=layer["forecastIndex"]<=(24 if source=="hourly" else 1 if source=="current" else 7))
        else:
            require(not WEATHER.intersection(layer))
        validate_style(layer)
        validate_element(layer)
        validate_text(layer)
        for key in ("x", "y", "w", "h", "rotation", "size", "spacing", "lines", "angle", "radius", "shadow",
                    "strokeWidth", "weight", "opacity", "sides", "blur", "sweep", "start", "lineHeight", "weekStart"):
            if key in layer:
                require(number(layer[key], -16384, 16384))
        require(all(number(layer[k], 1, 16384) for k in ("w", "h")) and
                all(number(layer[k], -16384, 16384) for k in ("x", "y")))
        for k, maximum in (("radius", 16384), ("sides", 64), ("shadow", 80), ("blur", 64), ("size", 1200), ("opacity", 1)):
            if k in layer:
                require(number(layer[k], 0, maximum))
        for key in ("fill", "gradient", "stroke", "accent"):
            if key in layer:
                require(color(layer[key]))
        for k in ("name", "text", "field", "format", "font", "align", "anchorX", "anchorY", "asset", "fit"):
            if k in layer:
                require(isinstance(layer[k], str) and len(layer[k]) <= (2000 if k == "text" else 200))
        for k in ("hidden","locked","flipX","flipY","italic","seconds","wrap"):
            if k in layer:
                require(type(layer[k]) is bool)
        if "asset" in layer:
            require(re.fullmatch("[a-f0-9]{64}", layer["asset"]))
        if layer.get("font"):
            require(valid_font(layer["font"]))
        for prop, options in {"align":("left","center","right"), "fit":("cover","contain","stretch"),
            "anchorX":("start","end","center","stretch"),"anchorY":("start","end","center","stretch")}.items():
            require(prop not in layer or layer[prop] in options)
        if "points" in layer:
            require(isinstance(layer["points"], list) and len(layer["points"]) <= 2000
                    and all(isinstance(p, list) and len(p) == 2 and all(number(x, -2, 2) for x in p)
                            for p in layer["points"]))
    require(sum(row.get("effect","none") != "none" for row in doc["layers"]) <= 12, "最多 12 个背景材质图层")
    require(sum(row["kind"] == "video" for row in doc["layers"]) <= 3, "最多三个视频图层")
    require(len(json.dumps(doc, ensure_ascii=False).encode()) <= 512 * 1024, "画板描述超过 512 KiB")


def preview_images(doc):
    # Do not persist arbitrary uploaded containers, EXIF or author-supplied MIME types.
    previews = {}
    for name in ("portrait", "landscape"):
        file = request.files.get(name)
        if not file:
            continue
        try:
            data = file.read(150001)
            require(len(data) <= 150000)
            with Image.open(io.BytesIO(data), formats=["JPEG"]) as image:
                w, h = image.size
                require(1 <= min(w,h) and max(w,h) <= 640)
                if "landscape" in doc:
                    require((w > h) == (name == "landscape"))
                result = io.BytesIO()
                image.convert("RGB").save(result, "JPEG", quality=86, optimize=True)
                require(result.tell() <= 150000)
                previews[name] = base64.b64encode(result.getvalue()).decode("ascii")
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            raise ValueError("预览图无效") from exc
    require(not previews or len(previews) == 2, "预览图无效")
    return previews


def publish_design(db, number, manifest):
    submission = db.execute("SELECT * FROM submissions WHERE draft=?", (number,)).fetchone()
    if not submission:
        return
    for digest in references(json.loads(submission["document"])):
        blob = db.execute("SELECT content FROM media WHERE project=? AND digest=?",
                          (submission["project"], digest)).fetchone()
        require(blob and hashlib.sha256(blob[0]).hexdigest() == digest, "素材已损坏")
        db.execute("INSERT OR IGNORE INTO assets VALUES (?,?)", (digest, blob[0]))
    db.execute("INSERT INTO design_releases VALUES (?,?,?)",
               (manifest["id"], manifest["version"], submission["document"]))


def native_manifest(project, doc, version, media):
    clock = project["kind"] == "clock"
    prefix = "remote.clock." if clock else "remote.calendar."
    m = dict(id=prefix+"studio."+project["id"], title=project["title"], version=version,
             author=project["author"], schemaVersion=1)
    paper, accent = "#FF"+doc["background"][1:], "#FF"+doc["accent"][1:]
    files = {}
    if project["kind"] == "pro":
        m.update(renderer=doc.get("renderer", "illustration.v1"), schemaVersion=3,
                 surfaces=dict(backdrop=paper, chrome=accent), defaults=dict(interactive=False))
        if m["renderer"] in ("illustration.v1", "photo.v1"):
            first = next((l for l in doc["layers"] if l["kind"] == "image" and not l.get("hidden")), None)
            if first:
                m.update(imageAsset=True)
                files["image"] = media[first["asset"]]["content"]
                m["defaults"]["fill"] = {"contain":"fit","stretch":"stretch"}.get(first.get("fit"),"crop")
        fonts = list(dict.fromkeys(f for l in layers_of(doc) for f in layer_fonts(l) if f in media))
        if fonts:
            m["fonts"] = []
            for digest in fonts:
                slot = "face-" + digest[:16]
                m["fonts"].append(dict(id=slot, title=media[digest]["label"][:38]))
                files["font."+slot] = media[digest]["content"]
            m["defaults"]["font"] = m["fonts"][0]["id"]
    elif clock:
        m.update(renderer=doc.get("renderer", "ultimate.orbit"), options=dict(background=paper, accent=accent))
    else:
        m.update(renderer=doc.get("renderer", "calendar.agenda"),
                 options=dict(backgroundStart=paper, backgroundEnd=paper, accent=accent))
    return m, files


def register_workshop(app, paths, connect, services, inspect_files, audit, check_version):
    studio = Blueprint("studio", __name__, url_prefix="/studio")

    @studio.errorhandler(ValueError)
    def invalid(exc):
        return {"error": str(exc)}, 400

    @studio.errorhandler(KeyError)
    @studio.errorhandler(TypeError)
    @studio.errorhandler(OverflowError)
    @studio.errorhandler(RecursionError)
    def incomplete(_):
        return {"error": "缺少必需字段或参数格式错误"}, 400

    def names():
        return {u["uid"]: k for k, u in g.users.items() if "uid" in u}

    def access(db, key, owner=False, write=False):
        if g.role not in ("developer", "admin"):
            abort(403)
        row = db.execute("""SELECT p.*, d.state, d.note, c.editing, (SELECT revision FROM submissions WHERE draft=p.latest) submitted,
            EXISTS(SELECT 1 FROM collaborators x WHERE x.project=p.id) shared
            FROM projects p LEFT JOIN drafts d ON p.latest=d.number
            LEFT JOIN collaborators c ON c.project=p.id AND c.member=? WHERE p.id=?""", (g.uid, key)).fetchone()
        if not row or (row["owner"] != g.uid and (owner or row["editing"] is None)):
            abort(404)
        result = dict(row)
        result["mine"] = row["owner"] == g.uid
        result["author"] = names().get(row["owner"], "已注销")
        result["editable"] = (result["mine"] or bool(row["editing"])) and row["state"] not in ("pending","approved")
        if write and not result["editable"]:
            abort(403)
        return result

    def revision(row):
        if str(row["rev"]) != request.form.get("rev"):
            abort(409, "已被其他人修改")

    def title():
        s = request.form["title"].strip()
        require(0 < len(s) <= 40 and all(x.isprintable() for x in s), "标题需为 1–40 个可见字符")
        return s

    @studio.get("")
    def library():
        if g.role not in ("admin", "developer"):
            abort(403)
        entries = []
        for product, path in paths.items():
            if request.args.get("product") not in ("", None, product):
                continue
            with connect(path) as db:
                for key, in db.execute("""SELECT id FROM projects WHERE owner=? OR id IN
                    (SELECT project FROM collaborators WHERE member=?)""", (g.uid,g.uid)):
                    row = access(db, key)
                    row.pop("body")
                    row.update(product=product, status={"approved":"adopted", "published":"adopted",
                               "rejected":"rejected", "pending":"pending"}.get(row["state"],"draft"))
                    if row["submitted"] and row["rev"] > row["submitted"] + 1:
                        row["status"] = "draft"
                    entries.append(row)
        entries.sort(key=lambda r:r["updated"], reverse=True)
        return render_template("library.html", entries=entries, kinds=KINDS, statuses=STATUS)

    @studio.post("/new")
    def new():
        if g.role not in ("developer", "admin"):
            abort(403)
        kind, key = request.form["kind"], secrets.token_hex(12)
        require(kind in KINDS)
        preset = request.form.get("preset","")
        require(not preset or preset in STARTERS[kind], "模板不适用于该类型")
        initial = {"preset":preset} if preset else {}
        product = "calendarmods" if kind == "pro" else "clockmods"
        with connect(paths[product], True) as db:
            db.execute("INSERT INTO projects(id,owner,kind,title,body) VALUES(?,?,?,?,?)",
                       (key, g.uid, kind, title(), services[product].encode(initial)))
        return redirect(url_for("studio.board", product=product, key=key))

    def library_files(db, key):
        return {r["digest"]:dict(r) for r in db.execute(
            "SELECT label,mime,digest,length(content) size FROM media WHERE project=? ORDER BY rowid", (key,))}

    @studio.get("/<product>/<key>")
    def board(product, key):
        with connect(paths[product]) as db:
            p = access(db, key)
            users = names()
            shares = {users[uid]:bool(edit) for uid, edit in db.execute(
                "SELECT member,editing FROM collaborators WHERE project=?", (key,)) if uid in users}
            data = dict(title=p["title"], key=key, kind=p["kind"], product=product, rev=p["rev"],
                        canEdit=p["editable"], owner=p["mine"], doc=snapshots.load(db,p),
                        files=library_files(db, key), shares=shares, status=p["state"], note=p["note"],
                        base=url_for("studio.board",product=product,key=key))
            return render_template("board.html", config=data)

    @studio.get("/<product>/<key>/thumbnail")
    def thumbnail(product, key):
        with connect(paths[product]) as db:
            p = access(db,key)
            return {"doc":snapshots.load(db,p)}

    @studio.get("/<product>/<key>/revision")
    def rev(product, key):
        with connect(paths[product]) as db:
            p = access(db,key)
            return {"rev":p["rev"],"editable":p["editable"],"state":p["state"]}

    @studio.post("/<product>/<key>/save")
    def save(product,key):
        with connect(paths[product], True) as db:
            p = access(db,key,write=True)
            revision(p)
            require(("patch" in request.form) != ("document" in request.form))
            operations = None
            if "patch" in request.form:
                raw = request.form["patch"]
                require(len(raw.encode()) <= snapshots.MAX_PATCH, snapshots.INVALID)
                operations = json.loads(raw)
                parsed = snapshots.apply(snapshots.load(db,p), operations)
            else:
                parsed = json.loads(request.form["document"])
            validate(parsed)
            meta = library_files(db,key)
            m,_ = native_manifest(p, {**parsed,"layers":[]}, 1, {})
            services[product].validate(m)
            prior = db.execute("SELECT renderer FROM themes WHERE id=?", (m["id"],)).fetchone()
            require(not prior or prior[0]==m["renderer"], "已上架的作品需保留原生模板，可创建副本更换")
            require(references(parsed) <= meta.keys(), "请先上传素材")
            for layer in layers_of(parsed):
                if layer["kind"] in ("image", "video") or "asset" in layer:
                    require(layer["kind"] in ("image","video") and
                            meta[layer["asset"]]["mime"].startswith(layer["kind"]+"/"), "素材类型错误")
                for f in layer_fonts(layer):
                    if f in meta:
                        require(meta[f]["mime"].startswith("font/"), "字体类型错误")
            return snapshots.write(db, p, title(), parsed, operations)

    @studio.post("/<product>/<key>/share")
    def share(product,key):
        name, mode = request.form["username"].strip(), request.form["mode"]
        with connect(paths[product], True) as db:
            access(db,key,owner=True)
            u = g.users.get(name)
            require(u and u["uid"] != g.uid and mode in ("view","edit","delete"), "请填写其他开发者的账号")
            if mode == "delete":
                db.execute("DELETE FROM collaborators WHERE project=? AND member=?", (key,u["uid"]))
            else:
                require(u["role"] == "developer" and not u.get("disabled"), "需要有效的开发者账号")
                db.execute("INSERT OR REPLACE INTO collaborators VALUES(?,?,?)", (key,u["uid"],int(mode=="edit")))
            return {"name":name, "mode":mode}

    @studio.post("/<product>/<key>/copy")
    def duplicate(product,key):
        new_key = secrets.token_hex(12)
        with connect(paths[product], True) as db:
            p = access(db,key)
            if not p["mine"] and not p["editing"]:
                abort(403)
            db.execute("INSERT INTO projects(id,owner,kind,title,body) VALUES(?,?,?,?,?)",
                       (new_key,g.uid,p["kind"],p["title"][:36]+" 副本",snapshots.encoded(snapshots.load(db,p))))
            db.execute("INSERT INTO media SELECT ?,digest,mime,label,content FROM media WHERE project=?", (new_key,key))
        return redirect(url_for("studio.board",product=product,key=new_key))

    @studio.post("/<product>/<key>/delete")
    def delete(product,key):
        with connect(paths[product],True) as db:
            p = access(db,key,owner=True)
            revision(p)
            require(not p["latest"],"已提交的作品须保留审核记录")
            db.execute("DELETE FROM projects WHERE id=?", (key,))
        return redirect(url_for("studio.library"))


    @studio.post("/<product>/<key>/fonts")
    def fonts(product, key):
        with connect(paths[product]) as db:
            access(db, key)
            return {"items": services[product].font_items(db)}

    @studio.post("/<product>/<key>/use-font")
    def use_font(product, key):
        digest = request.form["digest"]
        with connect(paths[product], True) as db:
            access(db, key, write=True)
            info = db.execute("""SELECT title,bytes FROM font_shelf JOIN assets USING(sha256)
                                 WHERE sha256=? AND listed=1""", (digest,)).fetchone()
            require(info, "该字体已下架")
            files = library_files(db, key)
            if digest not in files:
                data = info["bytes"]
                require(len(files)<80 and sum(x["size"] for x in files.values())+len(data)<=MEDIA_LIMIT,
                        "项目素材数量或总大小超出限制")
                require(hashlib.sha256(data).hexdigest() == digest, "字体数据损坏")
                mime = "font/otf" if data[:4] == b"OTTO" else "font/ttf"
                db.execute("INSERT INTO media VALUES (?,?,?,?,?)", (key,digest,mime,info["title"],data))
            return library_files(db, key)[digest]

    @studio.post("/<product>/<key>/upload")
    def upload(product, key):
        with connect(paths[product]) as db:
            access(db, key, write=True)
        file = request.files["file"]
        data = file.read(24 * 1024 * 1024 + 1)
        require(0 < len(data) <= 24 * 1024 * 1024, "文件为空或超过 24 MiB")
        if data[:4] in (b"OTTO", b"\x00\x01\x00\x00"):
            require(len(data) <= 16 * 1024 * 1024, "字体上限为 16 MiB")
            inspect_files({"font.face":data})
            mime = "font/otf" if data[:4] == b"OTTO" else "font/ttf"
        elif data[4:8] == b"ftyp" and data[8:12] in (b"isom", b"mp41", b"mp42", b"iso2", b"avc1"):
            require(b"moov" in data and b"mdat" in data, "MP4 缺少视频数据")
            mime = "video/mp4"
        elif data.startswith(b"\x1aE\xdf\xa3") and b"webm" in data[:256]:
            require(b"\x1f\x43\xb6\x75" in data, "WebM 缺少媒体帧")
            mime = "video/webm"
        else:
            require(len(data) <= 8 * 1024 * 1024, "图片上限为 8 MiB")
            inspect_files({"image":data})
            with Image.open(io.BytesIO(data)) as img:
                mime = img.get_format_mimetype()
        digest = hashlib.sha256(data).hexdigest()
        label = "".join(c for c in file.filename if c.isprintable()).strip()[:80] or "素材"
        with connect(paths[product], True) as db:
            access(db, key, write=True)
            files = library_files(db, key)
            if digest not in files:
                require(len(files) < 80 and sum(v["size"] for v in files.values()) + len(data) <= MEDIA_LIMIT,
                        "每个项目最多 80 个素材，共 80 MiB")
                db.execute("INSERT INTO media VALUES (?,?,?,?,?)", (key,digest,mime,label,data))
            return library_files(db, key)[digest]

    def media_response(db, key, digest):
        row = db.execute("SELECT mime,content FROM media WHERE project=? AND digest=?", (key,digest)).fetchone()
        if not row:
            abort(404)
        return send_file(io.BytesIO(row["content"]), mimetype=row["mime"], conditional=True)

    @studio.post("/<product>/<key>/remove-media")
    def remove_media(product,key):
        digest = request.form["digest"]
        with connect(paths[product],True) as db:
            p = access(db,key,owner=True,write=True)
            revision(p)
            live = snapshots.load(db,p)
            if "layers" in live:
                require(digest not in references(live), "画板正在使用此素材")
            for doc, in db.execute("SELECT document FROM submissions WHERE project=?", (key,)):
                require(digest not in json.loads(doc)["resources"], "历史提交引用了此素材")
            db.execute("DELETE FROM media WHERE project=? AND digest=?", (key,digest))
            db.execute("UPDATE projects SET rev=rev+1,updated=CURRENT_TIMESTAMP WHERE id=?", (key,))
            return {"rev":p["rev"]+1}

    @studio.get("/<product>/<key>/media/<digest>")
    def media(product, key, digest):
        with connect(paths[product]) as db:
            access(db, key)
            return media_response(db, key, digest)

    def unlisted(db, doc, meta):
        used = {f for layer in layers_of(doc) for f in layer_fonts(layer) if f in meta}
        return [{"digest":f, "name":meta[f]["label"]} for f in sorted(used)
                if not db.execute("SELECT 1 FROM font_shelf WHERE sha256=? AND listed=1",(f,)).fetchone()]

    @studio.post("/<product>/<key>/font-check")
    def font_check(product, key):
        with connect(paths[product]) as db:
            p = access(db,key,owner=True,write=True)
            revision(p)
            return {"missing": unlisted(db,snapshots.load(db,p),library_files(db,key))}

    @studio.post("/<product>/<key>/submit")
    def submit(product, key):
        service = services[product]
        with connect(paths[product], True) as db:
            p = access(db, key, owner=True, write=True)
            revision(p)
            doc = snapshots.load(db,p)
            require(doc.get("layers") and ("landscape" not in doc or doc["landscape"].get("layers")), "请先保存包含图层的设计")
            validate(doc)
            meta = library_files(db,key)
            missing = unlisted(db,doc,meta)
            if missing:
                require(request.form.get("confirmedFonts") == ",".join(f["digest"] for f in missing),
                        "存在未在商店上架的推荐字体，请重新检查并确认分发许可")
            doc["resources"] = {d:{"mime":meta[d]["mime"], "size":meta[d]["size"],
                **({"title":meta[d]["label"]} if meta[d]["mime"].startswith("font/") else {})} for d in references(doc)}
            blobs = {d:db.execute("SELECT * FROM media WHERE project=? AND digest=?", (key,d)).fetchone()
                     for d in doc["resources"]}
            fonts = [r for r in doc["resources"].values() if r["mime"].startswith("font/")]
            require(len(fonts) <= 8 and sum(r["size"] for r in fonts) <= 32*1024*1024,
                    "每款主题最多推荐 8 款字体，共 32 MiB")
            m, files = native_manifest(p, doc, 1, blobs)
            current = db.execute("SELECT version FROM themes WHERE id=?", (m["id"],)).fetchone()
            if current:
                m["version"] = current[0]+1
            check_version(db, m)
            service.inspect_package(m, files)
            inspect_files(files)
            previews = preview_images(doc)
            if previews:
                doc["previews"] = previews
            require(len(service.encode(doc)) <= 1024 * 1024, "预览包超出限制")
            number = db.execute("INSERT INTO drafts(manifest,actor,state) VALUES(?,?,'pending')",
                                (service.encode(m),g.user)).lastrowid
            db.executemany("INSERT INTO draft_files VALUES(?,?,?)", [(number,k,v) for k,v in files.items()])
            db.execute("INSERT INTO submissions VALUES(?,?,?,?)", (number,key,p["rev"],service.encode(doc)))
            db.execute("UPDATE projects SET latest=?,rev=rev+1,updated=CURRENT_TIMESTAMP WHERE id=?", (number,key))
            audit(db,"submit",m["id"],m["version"])
            return {"draft":number}

    @studio.get("/<product>/review/<int:number>/preview/<orientation>")
    def preview(product, number, orientation):
        if g.role not in ("admin","operator","reviewer"):
            abort(403)
        with connect(paths[product]) as db:
            row = db.execute("SELECT document FROM submissions WHERE draft=?", (number,)).fetchone()
            data = json.loads(row[0]).get("previews", {}).get(orientation) if row else None
            if not data:
                abort(404)
            return send_file(io.BytesIO(base64.b64decode(data)), mimetype="image/jpeg")

    @studio.get("/<product>/review/<int:number>")
    @studio.get("/<product>/review/<int:number>/media/<digest>")
    def review(product, number, digest=None):
        if g.role not in ("admin","operator","reviewer"):
            abort(403)
        with connect(paths[product]) as db:
            r = db.execute("""SELECT s.*,d.manifest,p.kind FROM submissions s JOIN drafts d ON d.number=s.draft
                             JOIN projects p ON p.id=s.project WHERE draft=?""", (number,)).fetchone()
            if not r:
                abort(404)
            doc = json.loads(r["document"])
            if digest:
                if digest not in doc["resources"]:
                    abort(404)
                return media_response(db, r["project"], digest)
            doc.pop("previews", None)
            meta = library_files(db,r["project"])
            data = dict(title=json.loads(r["manifest"])["title"],kind=r["kind"],product=product,
                        rev=r["revision"],canEdit=False,owner=False,review=number,doc=doc,
                        files={d:meta[d] for d in doc["resources"]},shares={},
                        base=url_for("studio.review",product=product,number=number))
            return render_template("board.html",config=data)

    app.register_blueprint(studio)
