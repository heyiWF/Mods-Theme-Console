import io
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from werkzeug.security import generate_password_hash

from console_app import create_app, SERVICES, connect


class ConsoleTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "secret").write_bytes(os.urandom(48))
        user_hash = generate_password_hash("test password")
        (self.root / "users.json").write_text(json.dumps({
            name: dict(role=name, hash=user_hash, stamp=name+"-1")
            for name in ("admin", "editor", "reviewer")}))
        self.paths = {key: self.root / (key+".db") for key in SERVICES}
        self.app = create_app(self.root, self.paths)
        self.app.testing = True
        self.client = self.app.test_client()
        self.login("admin")

    def login(self, name):
        self.client.get("/login")
        self.assertEqual(self.post("/login", username=name, password="test password").status_code, 302)

    def post(self, path, **data):
        with self.client.session_transaction() as session:
            data["csrf"] = session["csrf"]
        return self.client.post(path, data=data)

    def example(self, product):
        return json.loads(Path("vendor", product, "examples", "theme.json").read_text(encoding="utf8"))

    def save(self, product, manifest, **files):
        result = self.post("/"+product+"/save", manifest=json.dumps(manifest), **files)
        self.assertEqual(result.status_code, 200, result.get_data(as_text=True))
        return result.json["url"]

    def transition(self, path, action, token, **kw):
        return self.post(path+"/"+action, token=str(token), **kw)

    def test_workflow_and_product_isolation(self):
        for product in SERVICES:
            manifest = self.example(product)
            path = self.save(product, manifest)
            for url in ["/", path, "/audit", f"/{product}/edit", f"/{product}/edit?number=1"]:
                self.assertEqual(self.client.get(url).status_code, 200)
            self.transition(path, "publish", 1)
            self.transition(path, "submit", 1)
            self.transition(path, "approve", 1)
            with connect(self.paths[product]) as db:
                self.assertEqual(db.execute("SELECT state FROM drafts").fetchone()[0], "pending")
                self.assertEqual(db.execute("SELECT revision FROM catalog").fetchone()[0], 0)
            self.transition(path, "approve", 2)
            self.transition(path, "publish", 3)
            key = manifest["id"]
            for url in ["/", "/audit", f"/{product}/history/{key}", f"/{product}/edit?source={key}&version=1"]:
                self.assertEqual(self.client.get(url).status_code, 200)
            for action in ["withdraw","relist"]:
                self.transition(f"/{product}/visibility/{key}", action, 1)
            with connect(self.paths[product]) as db:
                self.assertEqual(db.execute("SELECT revision FROM catalog").fetchone()[0], 3)
                self.assertEqual(db.execute("SELECT count(*) FROM moderation").fetchone()[0], 6)
            self.assertEqual(self.post("/"+product+"/save", manifest=json.dumps(manifest)).status_code, 400)

    def test_privileges_rejection_stale_edits(self):
        self.assertEqual(self.client.post("/clockmods/save").status_code, 403)
        self.login("editor")
        m = self.example("clockmods")
        path = self.save("clockmods", m)
        self.transition(path, "submit", 1)
        self.assertEqual(self.transition(path, "approve", 2).status_code, 403)
        self.login("reviewer")
        self.assertEqual(self.client.get("/clockmods/edit").status_code, 403)
        self.transition(path, "reject", 2, note="重新检查")
        self.login("editor")
        self.assertIn("重新检查", self.client.get(path).get_data(as_text=True))
        req = dict(number="1", token="3", manifest=json.dumps(m))
        self.assertEqual(self.post("/clockmods/save", **req).status_code, 200)
        self.assertEqual(self.post("/clockmods/save", **req).status_code, 400)
        self.transition(path, "discard", 4)
        self.assertNotIn(m["id"], self.client.get("/").get_data(as_text=True))

    def test_assets_not_public_before_approval(self):
        m = self.example("calendarmods")
        m["imageAsset"] = True
        buf = io.BytesIO()
        Image.new("RGB", (8,8)).save(buf, format="PNG")
        data = buf.getvalue()
        path = self.save("calendarmods", m, image=(io.BytesIO(data), "image.png"))
        self.assertEqual(self.client.get(path+"/image").data, data)
        self.assertEqual(self.app.test_client().get(path+"/image").status_code, 302)
        with connect(self.paths["calendarmods"]) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM assets").fetchone()[0], 0)
        self.transition(path, "submit", 1)
        self.transition(path, "approve", 2)
        with patch("console_app.audit", side_effect=ValueError("failure")):
            self.transition(path, "publish", 3)
        with connect(self.paths["calendarmods"]) as db:
            self.assertEqual(db.execute("SELECT revision FROM catalog").fetchone()[0], 0)
            self.assertEqual(db.execute("SELECT state FROM drafts").fetchone()[0], "approved")
        self.transition(path, "publish", 3)
        self.save("calendarmods", dict(m, version=2), source=m["id"], source_version="1")
        with connect(self.paths["calendarmods"]) as db:
            self.assertEqual(db.execute("SELECT bytes FROM assets").fetchone()[0], data)

    def test_reject_invalid_input(self):
        m = self.example("calendarmods")
        for body in ["[]", "null", '{"id":"a","id":"b"}', json.dumps(dict(m, imageAsset=True)),
                     json.dumps(dict(m, unknown=True)), json.dumps(dict(m, title="\n"))]:
            response = self.post("/calendarmods/save", manifest=body)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.post("/calendarmods/save", manifest=json.dumps(dict(m,imageAsset=True)),
            image=(io.BytesIO(b"\x89PNG\r\n\x1a\nfake"), "test.png")).status_code, 400)

    def test_backup_restore(self):
        self.save("clockmods", self.example("clockmods"))
        def admin(command, folder, data=None):
            env = dict(os.environ, OPS_STATE=str(folder), CLOCK_DB=str(folder/"clockmods.db"),
                       CALENDAR_DB=str(folder/"calendarmods.db"))
            return subprocess.check_output([sys.executable, "manage.py", command], env=env, input=data)
        snapshot = admin("backup", self.root)
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            admin("restore", folder, snapshot)
            self.assertEqual((folder/"secret").read_bytes(), (self.root/"secret").read_bytes())
            with connect(folder/"clockmods.db") as db:
                self.assertEqual(db.execute("SELECT count(*) FROM drafts").fetchone()[0], 1)
            with self.assertRaises(subprocess.CalledProcessError):
                admin("restore", folder, snapshot)
