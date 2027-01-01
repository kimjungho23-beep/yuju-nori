"""Chrome에서 처음 켠 첫 화면을 재요. 게임·음성 꾸러미를 오프라인에 모두 저장하는 시간은 제외해요.

python tools/check_startup.py --live
python tools/check_startup.py --url http://127.0.0.1:8791/  # node tools/world/test/srv.mjs . 8791
"""
from argparse import ArgumentParser
from statistics import median
from time import monotonic

from playwright.sync_api import sync_playwright


HOME = """() => {
    if (typeof HO === 'undefined' || !window.RoundEngine ||
        typeof S === 'undefined' || S.screen !== 'home') return false;
    const cards = Array.from(document.querySelectorAll('#home .card .art img'));
    return cards.length >= 7 && cards.filter(i => i.offsetWidth).every(i => i.complete && i.naturalWidth);
}"""


def measure(browser, url, mbps):
    ctx = browser.new_context(
        locale='ko-KR', has_touch=True, viewport={'width': 1100, 'height': 688}, service_workers='block')
    try:
        page = ctx.new_page()
        # 연결은 실제로 유지해요. voiceWarm의 녹음 미리 받기만 꺼요.
        page.add_init_script("Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})")
        cdp = ctx.new_cdp_session(page)
        cdp.send('Network.enable')
        cdp.send('Network.emulateNetworkConditions', {
            'offline': False, 'latency': 60, 'downloadThroughput': int(mbps * 125000),
            'uploadThroughput': int(mbps * 125000)})
        urls, received, errors = {}, {}, []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def response(event):
            item = event['response']
            urls[event['requestId']] = item['url']
            if item['status'] >= 400:
                errors.append((item['status'], item['url']))

        def loaded(event):
            received[event['requestId']] = event['encodedDataLength']

        cdp.on('Network.responseReceived', response)
        cdp.on('Network.loadingFinished', loaded)
        start = monotonic()
        page.goto(url, wait_until='commit', timeout=60000)
        page.wait_for_function(HOME, timeout=45000)
        ready = monotonic()
        page.evaluate("""() => document.fonts.ready.then(() => Promise.all(
            [...document.images].filter(i => i.offsetWidth).map(i => i.decode().catch(() => 0))))""")
        page.wait_for_load_state('load', timeout=60000)
        loaded_at = monotonic()
        page.wait_for_timeout(400)  # 완성 직후 뒤따른 요청도 포함해요.
        transfers = [received[rid] for rid, source in urls.items() if rid in received and source.startswith(url)]
        if errors or not transfers:
            raise RuntimeError(errors or '첫 화면의 전송 기록을 찾을 수 없어요')
        return (page.evaluate('APP_VERSION'), round(1000 * (ready - start)),
                round(1000 * (loaded_at - start)), len(transfers), round(sum(transfers)))
    finally:
        ctx.close()


def main():
    options = ArgumentParser(description=__doc__)
    group = options.add_mutually_exclusive_group()
    group.add_argument('--url', default='http://127.0.0.1:8791/')
    group.add_argument('--live', action='store_true')
    options.add_argument('--runs', type=int, default=5)
    options.add_argument('--mbps', type=float, default=8)
    args = options.parse_args()
    if args.runs < 1 or args.mbps <= 0:
        options.error('횟수와 속도는 양수여야 해요')
    url = 'https://kimjungho23-beep.github.io/yuju-nori/' if args.live else args.url.rstrip('/') + '/'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel='chrome', args=[
            '--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11'])
        try:
            samples = []
            print(url, browser.version, args.mbps, 'Mbps / 60 ms / 1100 × 688')
            print('회차 버전 놀이카드(ms) 화면(ms) 요청수 전송량(B)')
            for i in range(args.runs):
                result = measure(browser, url, args.mbps)
                print(i + 1, *result, flush=True)
                samples.append(result)
            if len({row[0] for row in samples}) != 1:
                raise RuntimeError('측정 중 버전이 바뀌었어요')
            print('중앙값', samples[0][0], *[median(column) for column in list(zip(*samples))[1:]])
        finally:
            browser.close()


if __name__ == '__main__':
    main()
