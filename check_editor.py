"""Render a test response inside Chromium. No listening HTTP service is needed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_console import ConsoleTest

case = ConsoleTest()
case.setUp()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width":1440,"height":940})
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        def respond(route):
            req = route.request
            path = req.url.split("test.local", 1)[-1]
            if path == "/favicon.ico":
                route.fulfill(status=204)
                return
            result = case.client.open(path, method=req.method, data=req.post_data_buffer,
                                      content_type=req.headers.get("content-type"))
            route.fulfill(status=result.status_code, content_type=result.content_type, body=result.data)
        page.route("**/*", respond)
        for product in ["clockmods","calendarmods"]:
            page.goto("https://test.local/"+product+"/edit")
            page.locator("#import").set_input_files("vendor/"+product+"/examples/theme.json")
            page.wait_for_function("document.querySelector('#title').value.length>0")
            page.locator("button.primary").click()
            page.wait_for_url("**/draft/1")
            page.locator("h1").wait_for()
        page.goto("https://test.local/")
        assert page.locator("tbody tr").count()==2
        for w in (1440,390):
            page.set_viewport_size({"width":w,"height":900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if w == 390:
                assert page.locator("tbody .row a").first.bounding_box()["x"] < 350
            page.screenshot(path=f"test-results/console-{w}.png",full_page=True)
            page.goto("https://test.local/calendarmods/edit?number=1")
            page.locator("#title").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.screenshot(path=f"test-results/editor-{w}.png",full_page=True)
            page.goto("https://test.local/")
        assert not errors, errors
        browser.close()
finally:
    case.doCleanups()
