"""Exercise the built science explorer at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.locator('#loading').wait_for(state='hidden')
                assert page.locator('.intro-copy h1').inner_text() == 'Chirp Room'
                assert page.locator('[data-coolcode-commitments] a').is_visible()
                assert 'Retrieved' in page.locator('[data-coolcode-data-date]').inner_text()
                assert page.locator('.intro-art').evaluate('image => image.complete && image.naturalWidth > 0')
                assert page.locator('#scorecard tbody tr').count() == 3
                assert '+0.589' in page.inner_text('#result')
                assert page.locator('#permalink').get_attribute('href') == '#merger'
                for ms, hz in [(-40,45),(12,90),(34,235)]:
                    page.locator(f'[data-ms="{ms}"]').click()
                    assert f'{hz} Hz' in page.inner_text('#reading')
                page.locator('#inspect').press('ArrowLeft')
                assert not page.inner_text('#reading').startswith('34 ms')
                page.locator('#listen').click()
                page.wait_for_function("document.querySelector('#audioStatus').textContent.includes('Playback complete')")
                page.locator('[data-preset=earlier]').click()
                assert page.url.endswith('#earlier')
                assert page.locator('#moments').is_hidden()
                page.locator('[data-preset=match]').click()
                assert not page.locator('#invert').is_checked()
                assert '+0.018' in page.inner_text('#result')
                page.locator('#jump').click()
                page.locator('#align').click()
                assert page.locator('#scorecard tbody tr').nth(1).locator('td').nth(1).inner_text() == page.locator('#scorecard tbody tr').nth(2).locator('td').nth(1).inner_text()
                assert page.locator('#shiftLabel').inner_text() == '7 ms later'
                assert page.locator('#invert').is_checked()
                page.locator('[data-preset=second]').click()
                assert page.locator('#channel').input_value() == 'stereo'
                page.locator('#speed').select_option('0.5')
                page.locator('#listen').click()
                page.locator('#stop').click()
                assert page.locator('#stop').is_disabled()
                page.locator('#channel').select_option('liv')
                page.locator('#shift').press('ArrowRight')
                saved=page.url
                assert 'shift=7.25' in saved and 'channel=liv' in saved
                page.reload()
                page.locator('#plot').wait_for()
                assert page.locator('#shift').input_value() == '7.25'
                assert page.locator('#speed').input_value() == '0.5'
                assert page.locator('#channel').input_value() == 'liv'
                assert page.locator('#stop').is_disabled()
                page.locator('[data-preset=merger]').click()
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                for width in [390,320]:
                    page.set_viewport_size({"width":width,"height":844})
                    for key in ['match','earlier','second','merger']:
                        page.locator(f'[data-preset={key}]').click()
                        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                assert not errors, errors
                browser.close()
            print("Browser checks passed: project subpath, filters, source evidence and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
