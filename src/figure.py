"""Rebuild the comparison in the project README from aggregate board totals."""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def render():
    with (ROOT / 'data/may-2025/vw_icb_analysis.csv').open(encoding='utf-8') as f:
        boards = list(csv.DictReader(f))
    surrey, = [r for r in boards if r['ICB_CODE'] == 'QXU']
    assert len(boards) == 42
    def metrics(rows):
        items = sum(int(r['total_items']) for r in rows)
        tablets = sum(int(r['total_tablets']) for r in rows)
        nic = sum(float(r['total_nic']) for r in rows)
        return tablets / items, nic / items, nic / tablets
    local = metrics([surrey])
    pooled = metrics(boards)
    parts = ['''<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="338" viewBox="0 0 1080 338" role="img" aria-labelledby="title desc">
<title id="title">Surrey Heartlands compared with 42 Integrated Care Boards</title>
<desc id="desc">Higher tablet quantity per item accompanies higher net ingredient cost per item. Both costs per tablet round to the same figure.</desc>
<rect width="1080" height="338" rx="18" fill="#f3f7fb"/>
<g font-family="Arial,Helvetica,sans-serif" fill="#122f47">
<text x="38" y="45" font-size="17" font-weight="bold" fill="#00615d" letter-spacing="2">DAPAGLIFLOZIN  /  MAY 2025</text>
<text x="38" y="91" font-size="31" font-weight="bold">Surrey Heartlands and the 42-board average</text>
<circle cx="46" cy="130" r="8" fill="#0766b2"/><text x="64" y="136" font-size="19">Surrey Heartlands</text>
<circle cx="278" cy="130" r="8" fill="#007568"/><text x="296" y="136" font-size="19">Weighted average across all boards</text>
<path d="M370 170V300 M717 170V300" stroke="#cbd7e1"/>''']
    labels = ['Tablets per item', 'NIC per item', 'NIC per tablet']
    for i, label in enumerate(labels):
        x = 38 + 346 * i
        parts.append(f'<text x="{x}" y="191" font-size="21" font-weight="bold">{label}</text>')
        for values, y, colour in [(local, 214, '#0766b2'), (pooled, 263, '#007568')]:
            width = 196 * values[i] / max(local[i], pooled[i])
            value = [f'{values[i]:.2f}', f'£{values[i]:.2f}', f'£{values[i]:.4f}'][i]
            parts.append(f'<rect x="{x}" y="{y}" width="{width:.2f}" height="24" rx="4" fill="{colour}"/>')
            parts.append(f'<text x="{x+208}" y="{y+20}" font-size="21">{value}</text>')
    parts.append('</g></svg>')
    return '\n'.join(parts) + '\n'


if __name__ == '__main__':
    (ROOT / 'docs/icb-comparison.svg').write_text(render(), encoding='utf-8')
