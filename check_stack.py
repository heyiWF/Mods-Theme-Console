"""Exercise a new disposable Compose installation on the GitHub runner."""
import hashlib
import io
import json
import os
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8780"
API = {"clockmods": "http://127.0.0.1:8765", "calendarmods": "http://127.0.0.1:8766"}


def catalog(http, product):
    url = API[product] + "/v1/catalog"
    response = http.get(url)
    assert response.ok
    data = response.json()
    assert data["product"] == product
    tag = response.headers["etag"]
    cached = http.get(url, headers={"If-None-Match": tag})
    assert cached.status == 304 and not cached.body()
    return data


def release(page, product, sample):
    http = page.request
    before = catalog(http, product)
    path = Path("vendor") / product / "examples" / sample
    manifest = json.loads(path.read_text(encoding="utf-8"))
    page.goto(f"{BASE}/{product}/edit")
    page.locator("#import").set_input_files(path)
    page.wait_for_function("id => document.querySelector('#id').value === id", arg=manifest["id"])
    if product == "calendarmods":
        image = io.BytesIO()
        Image.new("RGB", (320, 200), "#25405d").save(image, format="PNG")
        page.locator("#withImage").check()
        page.locator("input[name=image]").set_input_files(
            {"name": "example.png", "mimeType": "image/png", "buffer": image.getvalue()})
    page.locator("#editor button.primary").click()
    page.wait_for_url("**/draft/*")
    detail = page.url
    for operation in ("submit", "approve", "publish"):
        assert catalog(http, product) == before
        page.goto(detail)
        page.locator(f'form[action$="/{operation}"] button').click()
        if operation == "publish":
            page.locator(".mods-confirm .mods-ok").click()
        page.wait_for_url(BASE + "/")
        assert "成功" in page.get_by_role("status").first.inner_text()
    current = catalog(http, product)
    assert current["revision"] == before["revision"] + 1
    key = manifest["id"]

    def item():
        return next(i for i in catalog(http, product)["items"] if i["manifest"]["id"] == key)

    assert item()["listed"]
    if product == "calendarmods":
        digest = item()["assets"]["image"]["sha256"]
        response = http.get(API[product] + "/v1/assets/" + digest)
        assert response.ok and hashlib.sha256(response.body()).hexdigest() == digest
    for action, listed in (("withdraw", False), ("relist", True)):
        page.locator(f'form[action$="/{key}/{action}"] button').click()
        with page.expect_response(lambda r: r.url.endswith(f"/{key}/{action}") and r.request.method == "POST"):
            page.locator(".mods-confirm .mods-ok").click()
        page.wait_for_load_state()
        page.get_by_role("status").first.wait_for()
        assert item()["listed"] is listed


def main():
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("Only for a disposable GitHub Actions runner")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.on("dialog", lambda dialog: dialog.accept())
        for product in API:
            assert catalog(page.request, product)["revision"] == 0
        page.goto(BASE + "/login")
        page.fill("[name=username]", "admin")
        page.fill("[name=password]", os.environ["OPS_BOOTSTRAP_PASSWORD"])
        page.locator("button.primary").click()
        page.wait_for_url(BASE + "/")
        release(page, "clockmods", "theme.json")
        release(page, "clockmods", "second.json")
        release(page, "calendarmods", "theme.json")
        assert catalog(page.request, "clockmods")["revision"] == 6
        assert catalog(page.request, "calendarmods")["revision"] == 3
        page.screenshot(path="test-results/compose-live.png", full_page=True)
        browser.close()


if __name__ == "__main__":
    main()
