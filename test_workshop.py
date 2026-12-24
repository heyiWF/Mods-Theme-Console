import io
import json
import unittest

from PIL import Image
from accounts import locked_users
from console_app import connect
import snapshots
import test_console


class WorkshopTest(unittest.TestCase):
    post = test_console.ConsoleTest.post
    login = test_console.ConsoleTest.login
    transition = test_console.ConsoleTest.transition

    def setUp(self):
        test_console.ConsoleTest.setUp(self)
        with locked_users(self.root) as users:
            for name in ("alice", "other", "operator"):
                role = "operator" if name == "operator" else "developer"
                users[name] = dict(role=role, hash=users["admin"]["hash"], stamp=name, uid=name+"-id")
        self.login("alice")
        self.doc = dict(schema=1,width=1080,height=2400,dpi=420,mode="adaptive",locale="zh-CN",
                        background="#122133",accent="#fefefe",
                        layers=[dict(id="a",kind="field",format="HH:mm {宜}",x=10,y=30,w=120,h=65)])
        self.path = self.post("/studio/new", kind="clock",title="时间").location

    def save(self, rev, **changes):
        return self.post(self.path+"/save", title="随风", rev=str(rev),document=json.dumps(dict(self.doc,**changes)))

    def test_admin_changes_invalidate_sessions_and_do_not_recycle_ownership(self):
        self.assertEqual(self.client.get("/users").status_code, 403)
        self.assertEqual(self.client.get("/audit").status_code, 403)
        self.assertEqual(self.client.get("/stats").status_code, 403)
        self.assertEqual(self.post("/clockmods/save",manifest="{}").status_code,403)
        alice = self.client
        self.client = self.app.test_client()
        self.login("admin")
        self.assertEqual(self.client.get("/users").status_code,200)
        self.assertEqual(self.client.get("/profile").status_code,200)
        self.post("/users",action="edit",username="alice",role="developer",stamp="alice",disabled="on")
        self.assertEqual(alice.get(self.path).status_code,302)
        with locked_users(self.root) as users:
            stamp = users["alice"]["stamp"]
            self.assertTrue(users["alice"]["disabled"])
        self.post("/users",action="remove",username="alice",stamp="alice")
        with locked_users(self.root) as users:
            self.assertIn("alice",users)
        self.post("/users",action="remove",username="alice",stamp=stamp)
        self.post("/users",action="create",username="alice",role="developer",password="test password")
        self.login("alice")
        self.assertEqual(self.client.get(self.path).status_code,404)

    def test_autosave_replay_and_compaction(self):
        path = self.paths["clockmods"]
        key = self.path.rsplit("/", 1)[-1]
        self.assertEqual(self.save(1).json["stored"], "checkpoint")

        def patch(rev, ops):
            return self.post(self.path+"/save", title="钟表", rev=str(rev), patch=json.dumps(ops))

        def move(x):
            return [[["layers", 0, "x"], x]]

        self.assertEqual(patch(2, move(42)).json["stored"], "delta")
        self.assertEqual(patch(2, move(51)).status_code, 409)
        self.assertEqual(patch(3, []).json["stored"], "metadata")
        for invalid in ([["layers", -1]], [["layers", 0, "kind"], "typo"], [["layers", True]], [["__proto__"], 1]):
            self.assertEqual(patch(4, move(63)+[invalid]).status_code, 400)
        clone = self.post(self.path+"/copy").location
        self.assertEqual(self.client.get(clone+"/thumbnail").json["doc"]["layers"][0]["x"], 42)
        stored = [patch(r, move(r)).json["stored"] for r in range(4, 30)]
        self.assertIn("checkpoint", stored)
        self.assertIn("delta", stored)
        self.assertEqual(self.client.get(self.path+"/thumbnail").json["doc"]["layers"][0]["x"], 29)
        with connect(path, True) as db:
            self.assertLessEqual(db.execute("SELECT count(*) FROM draft_delta WHERE project=?", (key,)).fetchone()[0],
                                 snapshots.MAX_CHAIN)
            db.execute("UPDATE draft_tip SET digest=zeroblob(32) WHERE project=?", (key,))
            p = db.execute("SELECT * FROM projects WHERE id=?", (key,)).fetchone()
            with self.assertRaisesRegex(ValueError, snapshots.DAMAGED):
                snapshots.load(db, p)

    def test_interactive_samples(self):
        from pathlib import Path
        from workshop import validate
        for name in ("weather-clock.mods", "weather-pro.mods", "planner-calendar.mods",
                     "planner-clock.mods", "planner-pro.mods"):
            package = (Path(__file__).parent / "docs" / name).read_bytes()
            self.assertEqual(package[:8], b"MODS/1\r\n")
            self.assertEqual(int.from_bytes(package[8:12], "little"), len(package)-12)
            validate(json.loads(package[12:])["doc"])

    def test_planner_and_shared_style_bindings_round_trip(self):
        from workshop import validate
        ink = {"id": "mainInk", "label": "日历颜色"}
        month = dict(id="cal", kind="month", x=10, y=20, w=340, h=300,
                     swipe=True, dateGroup="week_1", showTitle=True, showArrows=True,
                     showJump=True, titleSize=23, titleFormat="yyyy年M月", bindings={"fill": ink})
        agenda = dict(id="list", kind="agenda", x=10, y=325, w=340, h=120,
                      agendaRows=4, agendaTime=True, agendaLines=False, agendaEmpty="暂无日程",
                      dateGroup="week_1", bindings={"fill": ink})
        button = dict(id="add", kind="control", control="filled", action="addEvent",
                      x=100, y=450, w=120, h=48, dateGroup="week_1")
        wide = dict(width=800,height=360,dpi=160,mode="fit",accent="#112244",background="#ffffff",
                    layers=[dict(id="week",kind="week",x=0,y=0,w=500,h=80,swipe=True,bindings={"fill":ink})])
        field = dict(self.doc["layers"][0],format="{Tyme.印度阴阳历.全称} / {Tyme.节日.全部}",dateGroup="week_1")
        layers = [month,agenda,button,field]
        pages = [dict(wide,id="more",name="更多",layers=[dict(button,action="manageEvents")])]
        response = self.save(1, layers=layers, landscape=wide, pages=pages)
        self.assertEqual(200, response.status_code, response.data)
        saved = self.client.get(self.path+"/thumbnail").json["doc"]
        self.assertEqual(layers, saved["layers"])
        self.assertEqual(wide, saved["landscape"])
        self.assertEqual(pages, saved["pages"])
        for bad in (dict(month, swipe=1), dict(month,titleFormat="M"*81), dict(month,showTitle=None),
                    dict(month,dateGroup="outside group"), dict(month,titleSize=0), dict(agenda,agendaRows=0),
                    dict(agenda,agendaRows=1.5), dict(agenda,showTitle=True), dict(button,action="home"),
                    dict(button,bindings={"action":ink}), dict(month,bindings={"fill":{"id":"","label":"bad"}}),
                    dict(month,bindings={"fill":dict(ink, label=" ")}),
                    dict(month,bindings={"fill":dict(ink,extra=True)}), dict(month,bindings=[]),
                    dict(month,bindings={"opacity":ink}), dict(month,bindings={"fill":dict(ink,label="不同名称")})):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                validate(dict(self.doc,layers=[bad],landscape=wide))
        many = [dict(month,id=f"l{i}",bindings={"fill":dict(ink,id=f"s{i}")}) for i in range(65)]
        validate(dict(self.doc,layers=many[:-1]))
        with self.assertRaises(ValueError):
            validate(dict(self.doc,layers=many))

    def test_link_is_explicit_and_not_an_arbitrary_target(self):
        from workshop import validate
        link = dict(id="link",kind="control",control="outlined",action="url",x=1,y=2,w=80,h=50)
        for url in ("http://example.org/", "https://example.org:5443/item?a=1#b",
                    "https://例子.测试/日期", "https://example.org/" + "a"*512):
            validate(dict(self.doc,layers=[dict(link,url=url)]))
        for url in (None, 3, "", "javascript:alert(1)", "file:///tmp/x", "https:////", "//example.org",
                    "http://u:p@example.org/", "intent://open", "https://host:99999", "http://host:0",
                    "https://exa mple.org/", "https://example.org/\\abc", "https://example.org/\nnext",
                    "https://example.org/"+"x"*2048):
            with self.subTest(url=url), self.assertRaises(ValueError):
                validate(dict(self.doc,layers=[dict(link,url=url)]))
        for bad in (dict(link,action="home",url="https://example.org"),
                    dict(link,url="https://example.org",target="home"), dict(self.doc["layers"][0],url="https://example.org")):
            with self.assertRaises(ValueError):
                validate(dict(self.doc,layers=[bad]))

    def test_interactive_pages_and_forecasts(self):
        button = dict(id="go", kind="control", control="filled", text="Weather", x=12, y=12, w=132, h=48,
                      action="dialog", headline="Forecast", message="Open forecast?", target="forecast")
        icon = dict(id="sun", kind="weather", weatherSource="hourly", forecastIndex=24, x=0, y=0, w=48, h=48)
        wide = dict(width=800, height=360, dpi=160, mode="fit", background="#111111", accent="#eeeeee",
                    layers=[dict(button, action="open", target="home")])
        page = dict(wide, width=360, height=800, layers=[icon], id="forecast", name="预报", landscape=wide)
        for patch in (dict(control="custom"),dict(action="script"),dict(target="unknown"),
                      dict(target="https://example.org"),dict(action="back"),dict(message="x"*201)):
            self.assertEqual(self.save(1,layers=[dict(button,**patch)],pages=[page]).status_code,400)
        for pages in ([page,page], [dict(page,pages=[])], [dict(page,id="home")],
                      [dict(page,layers=[dict(icon,forecastIndex=25)])],
                      [dict(page,landscape=dict(wide,layers=[dict(icon,weatherSource="daytime",forecastIndex=8)]))],
                      [dict(page,layers=[dict(icon,kind="image",asset="f"*64)])]):
            self.assertEqual(self.save(1,layers=[button],pages=pages).status_code,400)
        self.assertEqual(self.save(1,layers=[button],pages=[page]).json["rev"],2)
        self.assertEqual(self.post(self.path+"/save",title="预报",rev="2",
                         patch=json.dumps([[["pages",0,"layers",0,"forecastIndex"],7]])).json["rev"],3)
        restored = self.client.get(self.path+"/thumbnail").json["doc"]
        self.assertEqual(restored["layers"][0]["target"],"forecast")
        self.assertEqual(restored["pages"][0]["layers"][0]["forecastIndex"],7)

    def test_dual_layout_validation(self):
        wide = dict(width=2400,height=1080,mode="fit",dpi=320,background="#000000",accent="#ffffff",
                    layers=self.doc["layers"])
        for fields in ({"width":400}, {"layers":[dict(self.doc["layers"][0], font="bogus")]},
                       {"unexpected":True}):
            self.assertEqual(self.save(1,landscape=dict(wide,**fields)).status_code,400)
        self.assertEqual(self.save(1,landscape=wide).json["rev"],2)
        response = self.post(self.path+"/save", title="双屏", rev="2",
                             patch=json.dumps([[[ "landscape","layers",0,"format"], "HH:mm"]]))
        self.assertEqual(response.json["rev"],3)
        doc = self.client.get(self.path+"/thumbnail").json["doc"]
        self.assertEqual(doc["landscape"]["layers"][0]["format"], "HH:mm")
        self.assertEqual(doc["layers"][0]["format"], "HH:mm {宜}")

    def test_collaboration_and_conflicts(self):
        self.assertEqual(self.save(1).json["rev"],2)
        self.login("other")
        self.assertEqual(self.client.get(self.path).status_code,404)
        self.login("alice")
        self.post(self.path+"/share",username="other",mode="view")
        self.login("other")
        self.assertEqual(self.client.get(self.path).status_code,200)
        self.assertEqual(self.save(2).status_code,403)
        self.assertEqual(self.post(self.path+"/copy").status_code,403)
        self.login("alice")
        self.post(self.path+"/share",username="other",mode="edit")
        self.login("other")
        self.assertEqual(self.save(2).json["rev"],3)
        self.assertEqual(self.post(self.path+"/submit",rev="3").status_code,404)
        copy=self.post(self.path+"/copy").location
        self.login("alice")
        self.assertEqual(self.save(2).status_code,409)
        self.post(self.path+"/share",username="other",mode="delete")
        self.login("other")
        self.assertEqual(self.client.get(self.path+"/thumbnail").status_code,404)
        self.assertEqual(self.client.get(copy).status_code,200)
        self.assertEqual(self.post(copy+"/delete",rev="1").status_code,302)

    def test_ui_language_does_not_rewrite_the_design(self):
        self.client.set_cookie("mods_lang", "en-US")
        page = self.client.get("/studio")
        self.assertEqual(page.headers["Content-Language"], "en-US")
        self.assertIn(b"My themes", page.data)
        self.assertIn("时间".encode(), page.data)
        self.assertIn(b"Shape", self.client.get(self.path).data)
        self.assertIn(b"Access denied", self.client.get("/users").data)
        self.assertEqual(self.save(1).status_code, 200)
        self.client.set_cookie("mods_lang", "zh-TW")
        self.assertIn("我的主題庫".encode(), self.client.get("/studio").data)
        self.assertEqual(self.client.get(self.path+"/thumbnail").json["doc"], self.doc)
        self.client.set_cookie("mods_lang", "invalid")
        self.assertIn("我的主题库".encode(), self.client.get("/studio").data)

    def test_material_surfaces_and_ordered_stops(self):
        layer = dict(id="flower", kind="motif", motif="Flower", x=10, y=20, w=300, h=220,
                     effect="acrylic", acrylicColor="#ebebfa", autoLuminosity=False,
                     luminosity=33, noise=2, gradient="#cc3344", fill="#eeff00",
                     stops=[dict(at=i*5, color="#9977ff") for i in range(1, 15)])
        stops = layer["stops"]
        self.client.set_cookie("mods_lang", "en-US")
        for patch in [dict(motif="not-a-shape"), dict(noise=21), dict(luminosity=-1),
                      dict(effect="frost"), dict(kind="line"), dict(autoLuminosity=1),
                      dict(stops=stops[::-1]), dict(stops=stops+[dict(at=80,color="#778899")]),
                      dict(stops=[stops[0],stops[0]]), dict(stops=[dict(at=True,color="#cc3333")])]:
            with self.subTest(patch=patch):
                result = self.save(1, layers=[dict(layer, **patch)])
                self.assertEqual(result.status_code, 400)
                self.assertNotRegex(result.json["error"], "[一-鿿]")
        self.assertEqual(self.save(1, layers=[layer]).status_code, 200)
        self.assertEqual(self.client.get(self.path+"/thumbnail").json["doc"]["layers"], [layer])

    def test_presets_and_layer_properties(self):
        for kind, preset in [("pro", "aurora"), ("calendar", "other"), ("clock", "iris")]:
            self.assertEqual(self.post("/studio/new", kind=kind, title="测试", preset=preset).status_code, 400)
        self.path = self.post("/studio/new", kind="clock", title="极光", preset="aurora").location
        self.assertIn(b'aurora', self.client.get(self.path).data)
        layer = dict(id="lens", kind="rect", effect="liquid", x=20, y=90, w=320, h=200,
                     bend=20, backdrop=1.5, tint=18, light=-64, vibrancy=130, rim=72, thickness=11)
        widget = dict(id="material", kind="material", component="spinner", bind="month",
                      x=80, y=64, w=64, h=64, state=True, icon="time", ink="#173452", value=38)
        for patch in [dict(bend=49), dict(backdrop=True), dict(thickness=0), dict(light=-181),
                      dict(effect="unknown"), dict(kind="line"), dict(wrap="true"), dict(blur=65)]:
            with self.subTest(patch=patch):
                self.assertEqual(self.save(1, layers=[dict(layer, **patch)]).status_code, 400)
        for patch in [dict(component="link"), dict(bind="other"), dict(component="card"),
                      dict(index=True), dict(index=5), dict(icon="html"), dict(state=1),
                      dict(ink="red"), dict(value=-1), dict(variant="shadow")]:
            with self.subTest(patch=patch):
                self.assertEqual(self.save(1, layers=[dict(widget, **patch)]).status_code, 400)
        panes = [dict(layer, id=str(n)) for n in range(13)]
        self.assertEqual(self.save(1, layers=panes).status_code, 400)
        self.assertEqual(self.save(1, layers=panes[:12]+[widget, dict(self.doc["layers"][0], wrap=True)]).json["rev"], 2)
        self.assertEqual(self.save(2, layers=[layer, widget]).json["rev"], 3)
        self.assertEqual(self.client.get(self.path+"/thumbnail").json["doc"]["layers"], [layer, widget])

    def test_preset_parameters_and_author_description(self):
        def layer(kind, **values):
            return dict(id=kind, kind=kind, x=0, y=0, w=200, h=200, **values)
        self.assertEqual(self.save(1, description="字"*501).status_code, 400)
        self.assertEqual(self.client.get("/fonts").status_code, 403)
        for invalid in (layer("status", indicator="contacts"), layer("status", iconSet="remote"),
                        layer("rect", indicator="battery"), layer("analog", numerals="bad"), layer("week", direction="diagonal"),
                        layer("month", showLunar=1), layer("progress", period="second"),
                        layer("progress", segments=11.5), layer("motif", petals=37),
                        layer("week", interval=0), layer("analog", rotateFields=True)):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.save(1, layers=[invalid]).status_code, 400)
        layers = [layer("status", indicator="battery", iconSet="lucide"),
                  layer("analog", numerals="roman"), layer("progress", period="quarter", meter="arc"),
                  layer("week", direction="vertical", weekStart=6, rotateFields=True, interval=2),
                  layer("month", showLunar=True), layer("motif", motif="bloom", petals=5)]
        self.assertEqual(self.save(1, description="作者简介", layers=layers).json["rev"], 2)

    def test_time_separator_options_only_apply_to_fields(self):
        clock = dict(id="time", kind="field", x=0, y=0, w=330, h=100, format="时间：HH:mm:ss",
                     blinkColon=True, colonBlinkRate="one_second",
                     bindings={"blinkColon": {"id":"blink", "label":"闪烁"},
                               "colonBlinkRate": {"id":"rate", "label":"频率"}})
        for invalid in (dict(blinkColon=1), dict(blinkColon="true"), dict(colonBlinkRate=500),
                        dict(colonBlinkRate="fast"), dict(kind="text", bindings={}),
                        dict(kind="week", bindings={})):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.save(1, layers=[dict(clock, **invalid)]).status_code, 400)
        for rev,rate in enumerate(("one_second", "half_second"), start=1):
            clock["colonBlinkRate"] = rate
            self.assertEqual(self.save(rev, layers=[clock]).json["rev"], rev+1)
            self.assertEqual(self.client.get(self.path+"/thumbnail").json["doc"]["layers"], [clock])

    def test_text_runs_use_utf16_and_reject_untrusted_properties(self):
        item = dict(self.doc["layers"][0], kind="text", text="A🌙B", role="supporting",
                    overflow="marquee", motion="slide_up", speed=40)
        run = dict(font="Georgia", size=42, weight=600, fill="#ff8800", **{"from":1,"to":3})
        for changes in ({"to":2},{"to":5},{"size":False},{"size":0},{"font":"url(test)"},{"code":"x"}):
            self.assertEqual(self.save(1,layers=[dict(item,runs=[{**run,**changes}])]).status_code,400)
        for changes in ({"role":"bad"},{"speed":5000},{"motion":"script"},{"runs":[run,run]},
                        {"runs":[dict(run,font="a"*64)]},{"kind":"week"}):
            self.assertEqual(self.save(1,layers=[{**item,**changes}]).status_code,400)
        self.assertEqual(self.save(1,layers=[dict(item,runs=[run])]).json["rev"],2)
        self.assertEqual(self.post(self.path+"/font-check",rev="2").json,{"missing":[]})
        self.assertEqual(self.post(self.path+"/submit",rev="2").json["draft"],1)

    def test_advanced_lens_is_versioned(self):
        lens = dict(id="lens", kind="ellipse", effect="liquid", optics=2, x=4, y=4, w=80, h=90,
                    depth=25, fresnel=60, magnify=105, dispersion=70)
        for patch in [dict(optics=1), dict(optics=True), dict(optics=None), dict(effect="frost"),
                      dict(depth=101), dict(fresnel=-1), dict(magnify=136), dict(dispersion=False)]:
            with self.subTest(patch=patch):
                self.assertEqual(self.save(1, layers=[dict(lens, **patch)]).status_code, 400)
        self.assertEqual(self.save(1, layers=[lens]).json["rev"], 2)
        self.assertEqual(self.client.get(self.path+"/thumbnail").json["doc"]["layers"], [lens])

    def test_validation_and_review(self):
        self.assertEqual(self.save(1,width=99999).status_code,400)
        self.assertEqual(self.save(1,renderer="photo.v1").status_code,400)
        self.assertEqual(self.save(1,layers=self.doc["layers"]*2).status_code,400)
        self.assertEqual(self.save(1,script="x").status_code,400)
        self.assertEqual(self.save(1).status_code,200)
        self.assertEqual(self.post(self.path+"/submit",rev="2").json["draft"],1)
        self.assertEqual(self.save(3).status_code,403)
        self.assertEqual(self.client.get("/studio/clockmods/review/1").status_code,403)
        self.assertEqual(self.transition("/clockmods/draft/1","approve",1).status_code,403)
        self.login("operator")
        self.assertEqual(self.client.get("/stats").status_code,200)
        self.assertEqual(self.client.get("/users").status_code,403)
        self.assertEqual(self.client.get(self.path).status_code,403)
        self.assertEqual(self.client.get("/studio/clockmods/review/1").status_code,200)
        self.transition("/clockmods/draft/1","reject",1,note="调整配色")
        self.assertEqual(self.client.get("/clockmods/edit?number=1").status_code,403)
        self.login("alice")
        self.assertIn("调整配色",self.client.get("/studio?tab=rejected").get_data(as_text=True))
        self.assertEqual(self.save(3,accent="#aa0022").status_code,200)
        self.assertEqual(self.post(self.path+"/submit",rev="4").json["draft"],2)
        self.login("operator")
        self.transition("/clockmods/draft/2","approve",1)
        self.transition("/clockmods/draft/2","publish",2)
        self.login("alice")
        self.assertEqual(self.save(5).status_code,200)
        self.assertEqual(self.post(self.path+"/submit",rev="6").json["draft"],3)
        with connect(self.paths["clockmods"]) as db:
            self.assertEqual(json.loads(db.execute("SELECT document FROM design_releases").fetchone()[0])["accent"],"#aa0022")
            self.assertEqual(json.loads(db.execute("SELECT manifest FROM drafts WHERE number=3").fetchone()[0])["version"],2)

    def test_reject_empty_video_container(self):
        header = b"\x1aE\xdf\xa3webm"
        response = self.post(self.path+"/upload", file=(io.BytesIO(header),"empty.webm"))
        self.assertEqual(response.status_code,400)
        with connect(self.paths["clockmods"]) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM media").fetchone()[0],0)

    def test_private_and_unused_assets_never_published(self):
        for kind in ("clock","calendar","pro"):
            self.login("alice")
            self.path = self.post("/studio/new", kind=kind, title="素材").location
            product = self.path.split("/")[2]
            def upload(color):
                image = io.BytesIO()
                Image.new("RGB",(32,32),color).save(image,format="PNG")
                image.seek(0)
                return self.post(self.path+"/upload",file=(image,"demo.png")).json["digest"]
            digest = upload("black")
            unused = upload("blue")
            layer=dict(id="i",kind="image",asset=digest,x=0,y=0,w=100,h=100)
            self.assertEqual(self.save(1,layers=[layer]).status_code,200)
            number = self.post(self.path+"/submit",rev="2").json["draft"]
            self.login("operator")
            path=f"/{product}/draft/{number}"
            preview=f"/studio/{product}/review/{number}/media/"
            self.assertEqual(self.client.get(preview+unused).status_code,404)
            self.assertEqual(self.client.get(preview+digest).status_code,200)
            self.transition(path,"approve",1)
            with connect(self.paths[product]) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM design_releases").fetchone()[0],number-1)
            self.transition(path,"publish",2)
            with connect(self.paths[product]) as db:
                self.assertEqual([row[0] for row in db.execute("SELECT sha256 FROM assets")],[digest])
                key=db.execute("SELECT id FROM themes").fetchone()[0]
            self.assertIn("查看画板快照",self.client.get(f"/{product}/history/{key}").get_data(as_text=True))
