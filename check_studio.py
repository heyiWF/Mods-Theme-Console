"""Browser regression for a disposable Compose stack, after check_stack.py."""
import os
import re
import secrets
import json
import hashlib
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from check_stack import BASE, API, catalog
from check_extensions import verify_extensions, verify_planner_samples


RENDER_CHECK = r"""async () => {
    const {draw,wrapLines}=await import("/static/render.js");
    const {starter,catalog}=await import("/static/templates.js");
    const {examples,validElement,proportion}=await import("/static/elements.js");
    const c=document.createElement("canvas");
    const ctx=c.getContext("2d",{willReadFrequently:true});
    c.width=c.height=160;
    const rect=(id,x,w,fill)=>({id,kind:"rect",x,y:0,w,h:160,fill});
    const bar=rect("bar",32,48,"#ffffff");
    const pane={...rect("lens",20,120,"#000000"),y:20,h:120,effect:"blur",backdrop:6,tint:0,vibrancy:100,rim:0};
    const doc={...starter("clock",""),background:"#000000",width:160,height:160,dpi:160,layers:[bar,pane]};
    const now=new Date("2028-02-29T12:30:45");
    const read=x=>ctx.getImageData(x,80,1,1).data[0];
    const paint=()=>draw(ctx,doc,doc,now,new Map());
    const verify=(test,name)=>{if(!test)throw Error(name)};
    paint();
    verify(read(80)>35&&read(80)<200&&read(2)===0,"Gaussian transition");
    Object.assign(pane,{effect:"liquid",backdrop:0,bend:0,thickness:20});
    paint();
    verify(read(24)===0&&read(52)===255,"zero refraction");
    pane.bend=18;
    paint();
    verify(read(24)>235&&read(52)===255,"inward refraction");
    bar.fill="#111111";
    paint();
    verify(read(24)<24,"stale glass cache");
    pane.kind="ellipse";pane.rotation=90;pane.flipX=true;
    paint();
    verify(read(52)>10&&read(52)<24,"inverse transform");
    const dot=rect("indicator",0,160,"#000000");
    Object.assign(dot,{kind:"progress",w:160,h:10,y:75,accent:"#ffffff",period:"minute"});
    doc.layers=[dot];paint();
    verify(read(110)>240&&read(140)<15,"minute progress");
    verify(proportion(now,"year")[1]===366&&proportion(now,"month")[1]===29,"leap year");
    ctx.font="14px sans-serif";
    const lines=wrapLines(ctx,"one two three four five six seven eight",53,2);
    verify(lines.length===2&&lines[1].endsWith("…")&&lines.every(l=>ctx.measureText(l).width<=54),"wrap");
    for(const example of Object.values(examples)){
      verify(validElement(example),example.name);
      doc.layers=[{...example,id:"element",x:0,y:0}];paint();
    }
    // Check actual glyphs, including dates on both sides of a month boundary.
    const labels=[],write=ctx.fillText.bind(ctx);
    ctx.fillText=(value,...args)=>{if(typeof value==="string"&&value.length>=2)labels.push(value);write(value,...args)};
    doc.layers=[{...examples.weekLunar,id:"week",x:0,y:0,interval:2}];
    for(const second of [0,2])draw(ctx,doc,doc,new Date(2028,1,29,9,0,second),new Map());
    ctx.fillText=write;
    verify(labels.length>=14&&labels[0]!==labels[7],"rotating lunar and cyclical dates");
    let count=0;
    for(const [kind,items] of Object.entries(catalog)){
      for(const [key] of items) {
        const theme=starter(kind,key);
        for(const [width,height,dpi] of [[360,800,160],[320,240,200],[540,320,240]]){
          c.width=width;c.height=height;
          draw(ctx,theme,{width,height,dpi},now,new Map());
          verify(ctx.getImageData(0,0,1,1).data[3]===255,key+" transparent canvas");
          if(width>height&&key==="aurora"){
            const pixel=ctx.getImageData(0,0,1,height).data;
            for(let i=0;i<pixel.length;i+=4)verify(pixel[i]===17&&pixel[i+1]===23&&pixel[i+2]===51,"letterbox");
          }
          count++;
        }
      }
    }
    return [Object.keys(examples).length,count];
}"""


def verify_playback(canvas):
    # Sample rendered frames directly. The viewer forbids page-side eval,
    # which wait_for_function uses for polling on some Chromium versions.
    samples = canvas.evaluate("""c => new Promise(resolve => {
        const colors = new Set(), end = performance.now() + 12000;
        function sample() {
            const red = c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0];
            if (red < 160) colors.add(red);
            if (colors.size >= 3 || performance.now() >= end) resolve([...colors]);
            else requestAnimationFrame(sample);
        }
        sample();
    })""")
    assert len(samples) >= 3, samples


def login(browser, username, password, errors):
    page = browser.new_page(viewport={"width": 1440, "height": 920})
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(BASE + "/login")
    page.fill("[name=username]", username)
    page.fill("[name=password]", password)
    page.locator("button.primary").click()
    page.wait_for_url(BASE + ("/studio" if username.startswith("designer") else "/"))
    return page


def verify_editor_tools(page):
    page.goto(BASE + "/studio")
    page.locator("#appearance").click()
    page.fill("[name=title]", "操作回归")
    page.select_option("[name=kind]", "clock")
    page.locator("#new-project button.primary").click()
    page.locator("#state").filter(has_text="已保存").wait_for()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    page.locator("[data-section=interactive]").click()
    page.locator("[data-key=control-filled]").click()
    page.locator("[data-prop=action]").select_option("dialog", force=True)
    page.get_by_role("button", name="新建并链接页面").click()
    page.locator("#page-name").fill("Forecast")
    page.locator("#page-name").press("Enter")
    page.locator("[data-key=control-switch]").click()
    page.locator("[data-prop=action]").select_option("snackbar", force=True)
    page.locator("[data-section=fields]").click()
    page.locator("[data-key=weather]").click()
    page.locator("[data-prop=weatherSource]").select_option("hourly", force=True)
    page.locator("[data-prop=forecastIndex]").select_option("24", force=True)
    page.locator("[data-page-id=home]").click()
    page.locator("#save").click()
    page.locator("#state").filter(has_text="已保存").wait_for()
    page.reload()
    expect(page.locator("[data-page-id]")).to_have_count(2)
    page.locator("#preview").click()
    page.locator("[data-control] md-filled-button").click()
    page.locator("md-dialog md-text-button").last.click()
    page.locator("[data-control] md-switch").click()
    page.locator(".mdc-snackbar--open").wait_for()
    page.locator("#flow-back").click()
    page.locator("[data-control] md-filled-button").wait_for()
    page.locator("#preview").click()
    page.locator("[data-section=shapes]").click()

    def prop(name):
        return page.locator(f"[data-prop={name}]").first

    def add(shape, *geometry):
        page.locator(f"[data-key={shape}]").click()
        for key, value in zip("xywh", geometry):
            prop(key).fill(str(value))
            prop(key).press("Tab")

    def drag(start, end):
        page.mouse.move(*start)
        page.mouse.down()
        page.mouse.move(*end, steps=6)
        page.mouse.up()

    add("rect", 70, 200, 95, 85)
    add("ellipse", 125, 410, 68, 75)
    sheet = page.locator("#sheet").bounding_box()

    def point(x, y):
        # Default artboard is 360 x 800 dp.
        return sheet["x"] + x * sheet["width"] / 360, sheet["y"] + y * sheet["height"] / 800

    drag(point(193, 448), point(218, 448))
    expect(prop("w")).to_have_value("95")
    expect(prop("h")).to_have_value("75")
    drag(point(172, 485), point(172, 497))
    expect(prop("h")).to_have_value("85")
    page.locator("#in").click()
    view = page.locator("#sheet").get_attribute("style")
    page.locator("[data-tab=layers]").click()
    rows = page.locator(".layer[data-layer]")
    chosen = rows.first.get_attribute("data-layer")
    rows.nth(1).locator("button").first.click()
    page.keyboard.press("Control+z")
    expect(page.locator("#sheet")).to_have_attribute("style", view)
    expect(page.locator(".layer.active")).to_have_attribute("data-layer", chosen)
    expect(prop("h")).to_have_value("75")
    prop("x").fill("-400")
    prop("x").press("Tab")
    expect(rows.first).to_have_class(re.compile("outside"))
    rows.first.locator("button").first.click()
    assert page.locator("#overlay").evaluate("""c => c.getContext('2d')
        .getImageData(0,0,c.width,c.height).data.some(n=>n>0)""")

    def center(row):
        r = row.locator("button").first.bounding_box()
        return r["x"] + r["width"]/2, r["y"] + r["height"]/2

    drag(center(rows.first), center(rows.nth(2)))
    expect(rows.nth(2)).to_have_attribute("data-layer", chosen)
    rows.first.locator("button").first.click()
    for index in (1, 2):
        rows.nth(index).locator("button").first.click(modifiers=["Shift"])
    rows.nth(1).click(button="right")
    expect(page.locator(".layer-menu [data-align]")).to_have_count(6)
    page.locator(".layer-menu [data-align=left]").click()
    page.locator("#inspector [data-arrange=y]").click()
    page.locator("#appearance").click()
    page.locator("#save").click()
    page.locator("#state").filter(has_text="已保存").wait_for()
    for width in (390, 1024, 1440):
        page.set_viewport_size({"width": width, "height": 920})
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight+1")


def main():
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("Only for a disposable GitHub Actions runner")
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--enable-unsafe-swiftshader"])
        sample = browser.new_page()
        sample.goto(BASE + "/static/player.html?kind=clock")
        sample.evaluate(Path("tests/studio-test.js").read_text(encoding="utf-8"))
        result = sample.evaluate("window.studioResult")
        assert result[0] == "PASS" and result[1][0] == "WebGL 2", result
        sample.close()
        verify_planner_samples(browser, BASE)
        admin = login(browser, "admin", os.environ["OPS_BOOTSTRAP_PASSWORD"], errors)
        for locale, title in [("en-US", "Themes"), ("zh-TW", "主題管理"), ("zh-CN", "主题管理")]:
            admin.locator(".language .mods-trigger").click()
            admin.locator(f'.mods-list [data-value="{locale}"]').click()
            expect(admin.locator("html")).to_have_attribute("lang", locale)
            expect(admin.locator("h1")).to_have_text(title)
        verify_editor_tools(admin)
        verify_extensions(admin, BASE)
        admin.goto(BASE + "/users")
        password = secrets.token_urlsafe(24)
        for name in ["designer1", "designer2", "ops"]:
            form = admin.locator("form.staff").first
            form.locator("[name=username]").fill(name)
            form.locator("[name=role]").select_option("operator" if name == "ops" else "developer")
            form.locator("[name=password]").fill(password)
            form.locator("button.primary").click()
            admin.locator("summary").filter(has_text="@"+name).wait_for()
        owner, peer, ops = [login(browser, name, password, errors)
                            for name in ["designer1", "designer2", "ops"]]
        for kind in ("clock", "calendar", "pro"):
            product = "calendarmods" if kind == "pro" else "clockmods"
            title = "画板 " + kind
            owner.goto(BASE + "/studio")
            owner.fill("[name=title]", title)
            owner.select_option("[name=kind]", kind)
            if kind == "clock":
                owner.locator("#browse").click()
                owner.locator("[data-preset=aurora]").click()
            elif kind == "pro":
                owner.locator("#browse").click()
                owner.locator("[data-preset=lagoon]").click()
            else:
                owner.locator("#new-project button.primary").click()
            owner.locator("#state").filter(has_text="已保存").wait_for()
            key = owner.url.rsplit("/", 1)[1]
            if kind == "clock":
                assert owner.evaluate(RENDER_CHECK) == [67, 36]
                owner.locator("#templates").click()
                owner.locator("[data-preset=mono]").click()
                owner.locator("#undo").click()
                assert not owner.locator("[data-section=surfaces]").count()
                owner.locator("[data-section=shapes]").click()
                assert owner.locator(".blocks.shapes button").count() == 35
                owner.locator("[data-key=Clover4Leaf]").click()
                owner.locator("[data-effect=frost]").click()
                owner.locator("[data-recipe=blur]").click()
                owner.locator("[data-recipe=frost]").click()
                owner.get_by_role("button", name="＋ 渐变", exact=True).click()
                owner.locator(".gradients .row button").first.click()
                stop = owner.locator(".stop-row").nth(1)
                stop.locator(".mods-color").click()
                owner.locator(".mods-hex").fill("#ff4081")
                owner.locator(".mods-ok").click()
                stop.locator("input[type=number]").fill("37")
                stop.locator("input[type=number]").press("Tab")
                owner.locator("[data-effect=acrylic]").click()
                owner.locator("[data-prop=autoLuminosity]").uncheck()
                owner.locator("[data-prop=luminosity]").fill("46")
                owner.locator("#time + .mods-trigger").click()
                owner.locator(".mods-clock input").first.fill("09")
                owner.locator(".mods-ok").click()
                assert "T09:" in owner.locator("#time").input_value()
                owner.locator("#now").click()
                owner.locator("[data-key=Flower]").click()
                owner.locator("[data-effect=liquid]").click()
                owner.locator("[data-action=toggle-optics]").click()
                assert not owner.locator("[data-prop=dispersion]").count()
                owner.locator("[data-action=toggle-optics]").click()
                owner.locator("[data-finish=棱镜]").click()
                owner.locator("[data-prop=dispersion]").fill("68")
                owner.locator("#compare-glass").click()
                owner.locator(".split-labels select").select_option("classic")
                owner.locator(".wipe").fill("36")
                assert owner.locator(".comparison canvas").count() == 3
                owner.locator("button.close").click()
                owner.locator("[data-prop=bend]").fill("26")
                owner.locator("[data-section=fields]").click()
                for field in ("电量百分比", "网络状态"):
                    owner.locator(f'[data-key="{field}"]').click()
                    expect(owner.locator("[data-prop=format]")).to_have_value("{" + field + "}")
                owner.locator("[data-section=elements]").click()
                owner.locator("[data-key=lucidebattery]").click()
                owner.locator("[data-key=androidnetwork]").click()
                owner.locator("[data-key=pistachio]").click()
                owner.select_option("[data-prop=hourHand]", "arrow")
                owner.locator("[data-key=meter0]").click()
                owner.select_option("[data-prop=period]", "hour")
                owner.locator("[data-section=shapes]").click()
                owner.locator("[data-key=star]").drag_to(owner.locator("#overlay"))
                owner.locator("[data-prop=sides]").fill("7")
                owner.keyboard.press("Tab")
                owner.locator("#save").click()
                owner.locator("#state").filter(has_text="已保存").wait_for()
                owner.locator("#share").click()
                owner.locator("dialog input").fill("designer2")
                owner.get_by_role("button", name="确认", exact=True).click()
                owner.get_by_text("已更新", exact=True).wait_for()
                owner.locator("button.close").click()
                peer.goto(owner.url)
                peer.locator("[data-key=宜]").click()
                peer.fill("[data-prop=format]", "宜 · {宜}")
                peer.locator("[data-key=秒钟]").click()
                peer.locator("[data-prop=blinkColon]").check()
                peer.locator("[data-prop=colonBlinkRate]").select_option("one_second",force=True)
                peer.locator("[data-bind-property]").click()
                peer.locator("[data-binding=property]").select_option("blinkColon",force=True)
                peer.locator("[data-binding=name]").fill("时钟冒号")
                peer.locator("[data-binding=save]").click()
                peer.locator("#save").click()
                peer.locator("#state").filter(has_text="已保存").wait_for()
                owner.reload()
                owner.locator("[data-tab=layers]").click()
                owner.get_by_title("宜",exact=True).wait_for()
                owner.select_option("#device",index=4)
                assert owner.locator("#canvas").evaluate("c=>c.width===2048 && c.height===1536")
                owner.select_option("#device",index=0)
                owner.locator("#split").click()
                expect(owner.locator("#landscape")).to_have_attribute("aria-pressed","true")
                expect(owner.locator("#rotate")).to_be_hidden()
                owner.locator("#portrait").click()
            if kind == "calendar":
                # A tiny VP8 fixture cycles four solid colors, one frame every 200 ms.
                owner.locator("#files").set_input_files(Path("tests/colors.webm"))
                owner.locator(".asset").first.wait_for()
                verify_playback(owner.locator("#canvas"))
            if kind == "pro":
                owner.locator("#files").set_input_files(Path("test-results/studio-clock.png"))
                owner.locator(".asset").first.wait_for()
            if kind in ("calendar", "pro"):
                owner.locator("#save").click()
                owner.locator("#state").filter(has_text="已保存").wait_for()
                owner.locator("#export").click()
                with owner.expect_download() as bundle:
                    owner.locator("#bundle").click()
                owner.locator("button.close").click()
                preview = browser.new_page()
                preview.on("pageerror", lambda exc: errors.append(str(exc)))
                preview.goto(BASE + "/static/player.html?kind=" + kind)
                preview.set_input_files("#open", bundle.value.path())
                expect(preview.locator("#presets")).to_have_value("", timeout=20000)
                if kind == "calendar":
                    verify_playback(preview.locator("#screen"))
                else:
                    preview.locator("#screen[data-engine]").wait_for()
                preview.locator("#freeze").click()
                damaged = bytearray(bundle.value.path().read_bytes())
                damaged[-1] ^= 1
                preview.set_input_files("#open", dict(name="corrupt.mods", mimeType="application/octet-stream",
                                                       buffer=bytes(damaged)))
                expect(preview.locator("#info")).to_contain_text(re.compile("摘要|Cannot open"))
                preview.close()
            if kind == "calendar":
                # Reopen in portrait with a paused video on the other board.
                owner.locator("#split").click()
                owner.locator("#save").click()
                owner.locator("#state").filter(has_text="已保存").wait_for()
                owner.reload(wait_until="domcontentloaded")
                expect(owner.locator("#portrait")).to_have_attribute("aria-pressed","true")
            owner.screenshot(path="test-results/studio-"+kind+".png")
            owner.locator("#submit").click()
            owner.locator("#content textarea").fill("简介 " + kind)
            owner.get_by_role("button",name="确认提交").click()
            owner.wait_for_url("**/studio?tab=pending")
            ops.goto(BASE + "/")
            ops.locator("tr").filter(has_text=title).locator('a[href*="/draft/"]').first.click()
            review_url = ops.url
            expect(ops.locator(".proofs img")).to_have_count(2)
            ops.locator('a[href*="/review/"]').click()
            ops.locator("#layers .layer").first.wait_for()
            assert not ops.locator("#submit").count()
            ops.locator("#back").click()
            ops.locator("form[action$='/approve'] button").click()
            ops.goto(review_url)
            ops.locator("form[action$='/publish'] button").click()
            ops.locator(".mods-confirm .mods-ok").click()
            ops.wait_for_url(BASE + "/")
            owner.goto(BASE + "/studio?tab=adopted")
            owner.get_by_text(title,exact=True).wait_for()
            m = next(i["manifest"] for i in catalog(ops.request, product)["items"]
                     if i["manifest"]["id"].endswith(key))
            response = ops.request.get(f"{API[product]}/v1/designs/{m['id']}/1")
            assert response.ok
            doc = json.loads(response.body())
            assert set(doc["previews"]) == {"portrait", "landscape"}
            if kind == "clock":
                assert doc["landscape"]["width"] > doc["landscape"]["height"]
                assert any(l.get("blinkColon") and l.get("colonBlinkRate") == "one_second"
                           and l["bindings"]["blinkColon"]["label"] == "时钟冒号"
                           for l in doc["layers"])
            details = ops.request.get(f"{API[product]}/v2/catalog").json()
            meta = next(x["details"] for x in details["items"] if x["manifest"]["id"] == m["id"])
            assert meta["description"] == "简介 " + kind
            assert meta["design"] == hashlib.sha256(response.body()).hexdigest()
            if kind == "clock":
                assert {l["indicator"]: l["iconSet"] for l in doc["layers"] if l["kind"] == "status"} == {
                    "network": "android", "battery": "lucide"}
                assert any(l.get("sides") == 7 for l in doc["layers"])
                assert {"{电量百分比}", "{网络状态}"} <= {l.get("format") for l in doc["layers"] if l["kind"] == "field"}
                assert any(l.get("motif") == "Clover4Leaf" and l.get("effect") == "acrylic"
                           and l["luminosity"] == 46 and l["stops"] == [{"at": 37, "color": "#ff4081"}]
                           for l in doc["layers"])
                assert any(l.get("motif") == "Flower" and l.get("effect") == "liquid" and l.get("optics") == 2 and l["bend"] == 26
                           and l["dispersion"] == 68 for l in doc["layers"])
                assert any(l.get("period") == "hour" for l in doc["layers"])
                assert any(l.get("hourHand") == "arrow" for l in doc["layers"])
                assert not any(l["kind"] == "material" for l in doc["layers"])
            if kind == "pro":
                assert len(doc["resources"]) == 1
                digest = next(iter(doc["resources"]))
                asset = ops.request.get(f"{API[product]}/v1/assets/{digest}")
                assert hashlib.sha256(asset.body()).hexdigest() == digest
        ops.goto(BASE + "/stats")
        ops.get_by_role("heading", name="运营统计").wait_for()
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    main()
