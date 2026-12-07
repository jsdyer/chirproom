"""Freeze the three Hanford series published with the GW150914 discovery figure."""
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen

base = 'https://gwosc.org/s/events/GW150914/P150914/fig1-'
out = {}
for key in ('observed','waveform','residual'):
    url = base + key + '-H.txt'
    with urlopen(url, timeout=45) as response:
        raw = response.read()
    rows = [list(map(float, line.split())) for line in raw.splitlines() if line and not line.startswith(b'#')]
    assert 3400 < len(rows) < 3500 and all(abs(t-rows[0][0]-i/16384)<1e-8 for i,(t,v) in enumerate(rows))
    out[key] = dict(source=url, sha256=sha256(raw).hexdigest(), start=rows[0][0], rate=4096,
                    samples=[round(v,5) for t,v in rows[::4]])
(Path(__file__).resolve().parents[1]/'web/data/figure-one.json').write_text(json.dumps(out,indent=2)+'\n')
