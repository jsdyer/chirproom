"""Reproduce the fixed three-detector listening example from GWOSC GWTC-1 version 3."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from refresh import process, RATE
from source import fetch, DATA

BASE = 'https://gwosc.org/eventapi/json/GWTC-1-confident/GW170814/v3/'
START = 1186741846
REFERENCE = 1186741861.5
PINS = {
    'H-H1': '091f0b71beab1957c4cc51480248a1ff844bd2712bb9b31e7d48901afc18f064',
    'L-L1': '0745a7049c896403d76c894601310335101a83ca5df6e69694ad66834fed4825',
    'V-V1': 'cff0ef441ed9087835f7d73efdff498eb019d73fb120e9c775c5da86248a22ff',
}


def collect(folder=None):
    traces = []
    for detector, digest in PINS.items():
        url = BASE + f'{detector}_GWOSC_4KHZ_R1-{START}-32.txt.gz'
        raw = (folder / (detector+'.gz')).read_bytes() if folder else fetch(url)
        if sha256(raw).hexdigest() != digest:
            raise ValueError(f'Review the changed {detector} recording before replacing this edition')
        traces.append(process(detector,url,raw,START,REFERENCE))
    return dict(event='GW170814',version=3,checked='2026-12-06',rate=RATE,
                referenceGPS=REFERENCE,inputSeconds=32,traces=traces)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,help='Use local H-H1.gz, L-L1.gz and V-V1.gz')
    parser.add_argument('--check',action='store_true')
    args = parser.parse_args()
    text = json.dumps(collect(args.folder),allow_nan=False,separators=(',',':'))+'\n'
    out = DATA/'GW170814.json'
    if args.check:
        if out.read_text()!=text:
            raise SystemExit('Review differences in the processed traces')
    else:
        out.write_text(text)
