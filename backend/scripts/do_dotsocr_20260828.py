#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""dots.ocr chỉ chạy trên các TRANG CÓ ĐÁP ÁN — 40s/trang nên không quét cả bộ."""
import os, sys, json, time, signal, tempfile
from pathlib import Path
for _b in ('OMP_NUM_THREADS','MKL_NUM_THREADS','TOKENIZERS_PARALLELISM'):
    os.environ.setdefault(_b, '1')
try: os.nice(10)
except Exception: pass
GOC = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/VẬT TƯ/backend/data/ocr-lam-viec')
RA = GOC / 'do-4-may'
G = json.load(open(RA / 'bo_mau_chuan.json', encoding='utf-8'))
HAN = 300
class HetGio(Exception): pass
signal.signal(signal.SIGALRM, lambda s, f: (_ for _ in ()).throw(HetGio()))
import pymupdf
from mlx_vlm import load, generate
from mlx_vlm.prompt_utils import apply_chat_template
t0 = time.time()
mo, xl = load('mlx-community/dots.ocr-4bit', trust_remote_code=True)
print(f'nạp mô hình {time.time()-t0:.0f}s', flush=True)
NHAC = ('Extract the full content of this page. Output tables as HTML with correct '
        'rowspan/colspan. Preserve Vietnamese diacritics and all digits exactly.')
dich = RA / 'dotsocr.ndjson'
xong = set()
if dich.exists():
    for l in open(dich, encoding='utf-8'):
        try:
            r = json.loads(l); xong.add((r['tep'], r['trang'][0]['so']))
        except Exception: pass
with open(dich, 'a', encoding='utf-8') as f:
    for k, g in enumerate(G, 1):
        if (g['tep'], g['trang']) in xong: continue
        d = pymupdf.open(g['tep']); pg = d[g['trang'] - 1]
        p = Path(tempfile.gettempdir()) / f'dots_{k}.png'
        pg.get_pixmap(dpi=200).save(p); d.close()
        bg = time.time(); chu = ''; loi = None
        try:
            signal.alarm(HAN)
            vb = apply_chat_template(xl, mo.config, NHAC, num_images=1)
            out = generate(mo, xl, vb, [str(p)], max_tokens=3000, verbose=False)
            chu = out.text if hasattr(out, 'text') else str(out)
        except HetGio: loi = 'HẾT GIỜ'
        except Exception as e: loi = f'{type(e).__name__}: {e}'[:200]
        finally:
            signal.alarm(0); p.unlink(missing_ok=True)
        gy = round(time.time() - bg, 1)
        f.write(json.dumps({'ten': Path(g['tep']).name, 'nhom': g['loai'], 'tep': g['tep'], 'may': 'dotsocr',
                            'so_trang': 1, 'giay': gy, 'giay_moi_trang': gy, 'so_ky_tu': len(chu),
                            'so_bang': chu.lower().count('<table'), 'loi': loi,
                            'trang': [{'so': g['trang'], 'chu': chu}]}, ensure_ascii=False) + '\n'); f.flush()
        print(f'[{k:>2}/{len(G)}] {g["ma"]} {Path(g["tep"]).name[:38]:40s} tr{g["trang"]:>2} '
              f'{gy:>6.1f}s {len(chu):>6}kt' + (f'  ⚠{loi}' if loi else ''), flush=True)
print('XONG dotsocr')
