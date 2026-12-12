"""Browser regression for a disposable Compose stack, after check_stack.py."""
import os
import secrets
import json
import hashlib
from pathlib import Path

from playwright.sync_api import sync_playwright
from check_stack import BASE, API, catalog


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


def main():
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("Only for a disposable GitHub Actions runner")
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        admin = login(browser, "admin", os.environ["OPS_BOOTSTRAP_PASSWORD"], errors)
        admin.goto(BASE + "/users")
        password = secrets.token_urlsafe(24)
        for name in ["designer1", "designer2", "ops"]:
            form = admin.locator("form.staff").first
            form.locator("[name=username]").fill(name)
            form.locator("[name=role]").select_option("operator" if name == "ops" else "developer")
            form.locator("[name=password]").fill(password)
            form.locator("button").click()
            admin.locator("summary").filter(has_text="@"+name).wait_for()
        owner, peer, ops = [login(browser, name, password, errors)
                            for name in ["designer1", "designer2", "ops"]]
        for kind in ("clock", "calendar", "pro"):
            product = "calendarmods" if kind == "pro" else "clockmods"
            title = "画板 " + kind
            owner.goto(BASE + "/studio")
            owner.fill("[name=title]", title)
            owner.select_option("[name=kind]", kind)
            owner.locator("button.primary").click()
            owner.locator("#state").filter(has_text="已保存").wait_for()
            key = owner.url.rsplit("/", 1)[1]
            if kind == "clock":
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
                peer.locator("#save").click()
                peer.locator("#state").filter(has_text="已保存").wait_for()
                owner.reload()
                owner.locator("[data-tab=layers]").click()
                owner.get_by_title("宜",exact=True).wait_for()
                owner.select_option("#device",index=4)
                assert owner.locator("#canvas").evaluate("c=>c.width===2048 && c.height===1536")
                owner.select_option("#device",index=0)
            if kind == "calendar":
                # A tiny VP8 fixture cycles four solid colors, one frame every 200 ms.
                owner.locator("#files").set_input_files(Path("tests/colors.webm"))
                owner.locator(".asset").first.wait_for()
                owner.wait_for_function("""() => {
                    const c = document.querySelector('#canvas');
                    const pixel = c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0];
                    if (pixel === 204 || pixel > 160) return false;
                    window.frameSamples ??= new Set();
                    return window.frameSamples.add(pixel).size >= 3;
                }""")
            if kind == "pro":
                owner.locator("#files").set_input_files(Path("test-results/studio-clock.png"))
                owner.locator(".asset").first.wait_for()
                owner.locator("#save").click()
                owner.locator("#state").filter(has_text="已保存").wait_for()
            owner.screenshot(path="test-results/studio-"+kind+".png")
            owner.locator("#submit").click()
            owner.get_by_role("button",name="确认提交").click()
            owner.wait_for_url("**/studio?tab=pending")
            ops.goto(BASE + "/")
            ops.locator("tr").filter(has_text=title).locator('a[href*="/draft/"]').first.click()
            review_url = ops.url
            ops.locator('a[href*="/review/"]').click()
            ops.locator("#layers .layer").first.wait_for()
            assert not ops.locator("#submit").count()
            ops.locator("#back").click()
            ops.locator("form[action$='/approve'] button").click()
            ops.goto(review_url)
            ops.locator("form[action$='/publish'] button").click()
            ops.wait_for_url(BASE + "/")
            owner.goto(BASE + "/studio?tab=adopted")
            owner.get_by_text(title,exact=True).wait_for()
            m = next(i["manifest"] for i in catalog(ops.request, product)["items"]
                     if i["manifest"]["id"].endswith(key))
            response = ops.request.get(f"{API[product]}/v1/designs/{m['id']}/1")
            assert response.ok
            doc = json.loads(response.body())
            if kind == "clock":
                assert any(l.get("sides") == 7 for l in doc["layers"])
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
