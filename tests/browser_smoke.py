import os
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
                browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.locator('#loading').wait_for(state='hidden')
                assert page.locator('.intro-copy h1').inner_text() == 'Chirp Room'
                assert page.locator('[data-coolcode-commitments] a').is_visible()
                assert 'Retrieved' in page.locator('[data-coolcode-data-date]').inner_text()
                assert page.locator('.intro-art').evaluate('image => image.complete && image.naturalWidth > 0')
                page.click('#challenge-link')
                page.wait_for_selector('#pair-question')
                page.locator('#labs').wait_for(state='hidden')
                assert page.url.endswith('#challenge')
                page.click('[data-clip="0"]')
                page.wait_for_function("document.querySelector('#pair-status').textContent.includes('finished')")
                page.select_option('#pair-speed','0.5')
                page.click('[data-clip="1"]')
                page.click('#pair-stop')
                assert page.is_disabled('#pair-stop')
                page.click('#pair-visual summary')
                for width in (320,1280):
                    page.set_viewport_size(dict(width=width,height=900))
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    page.locator('#challenge').screenshot(path=str(screenshots/f'listen-{width}.png'))
                for _ in range(int(page.inner_text('#round').split()[3])):
                    page.click('[data-answer="0"]')
                    assert page.is_disabled('[data-answer="1"]')
                    assert 'GW' in page.inner_text('#verdict')
                    if 'Play again' == page.inner_text('#pair-next'):
                        assert 'Final score' in page.inner_text('#verdict')
                    page.click('#pair-next')
                assert 'Round 1' in page.inner_text('#round')
                assert '0 correct' in page.inner_text('#round')
                page.click('#challenge a[href="#merger"]')
                page.locator('#explorer').wait_for(state='visible')
                page.locator('.intro-copy a[href="#canada"]').click()
                for width in (320,1280):
                    page.set_viewport_size(dict(width=width,height=900))
                    for view, visible in [('observed',['observed']),('both',['observed','waveform']),('residual',['residual'])]:
                        page.locator(f'[data-trace={view}]').click()
                        assert [i for i in ('observed','waveform','residual') if page.locator('#'+i).is_visible()] == visible
                        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator('#canada a[href="#merger"]').click()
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
                page.goto(page.url.split("#")[0]+"#three-sites")
                page.reload()
                page.locator('#three-lab').wait_for()
                assert page.locator('#three-readings tbody tr').count()==3
                page.locator('#three-inspect').press('ArrowLeft')
                moment=page.locator('#three-time').inner_text()
                page.locator('#site').select_option('V1')
                assert page.locator('#three-time').inner_text()==moment
                assert 'Virgo' in page.locator('#three-name').inner_text()
                page.locator('#three-play').click()
                page.wait_for_function("document.querySelector('#three-status').textContent.includes('Playback complete')")
                page.locator('#three-window').select_option('second')
                page.locator('#three-speed').select_option('0.5')
                page.locator('#three-play').click()
                page.locator('#site').select_option('H1')
                assert page.locator('#three-stop').is_disabled()
                page.locator('#three-window').select_option('earlier')
                page.locator('#sky-fit').select_option('full')
                assert page.locator('#three-area').inner_text()=='60 square degrees'
                assert page.locator('#two-area').inner_text()=='700 square degrees'
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.locator('#three-sites').screenshot(path=str(screenshots/'three.png'))
                assert not errors, errors
                browser.close()
            print("Browser checks passed: project subpath, filters, source evidence and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
