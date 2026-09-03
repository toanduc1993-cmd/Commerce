#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""Cầu nối vòng 1 → bộ bóc cũ.

Vòng 1 cho MỖI TRANG hai bản chữ khác nhau, do hai máy khác nhau đọc:
    chu_dau  — Apple Vision. Mạnh phần ĐẦU chứng từ: số, ngày, MST (đo được 34/34).
    chu_bang — Docling.      Mạnh phần BẢNG: giữ dòng–cột (26/42 so với 1/42 của Vision).
Bộ bóc cũ chỉ nhận MỘT chuỗi cho cả tệp. Nối chu_dau TRƯỚC rồi chu_bang SAU:
biểu thức bắt số/ngày/MST quét từ đầu nên gặp bản Vision trước; bộ dựng bảng quét
cả chuỗi nên vẫn thấy phần Docling.

Bỏ qua trang đã gắn cờ bo_trang (trang PR trong bộ hồ sơ ghép — lệnh anh Hưng 29/08).
"""
import json, pickle, sys
from pathlib import Path

RA = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec' / 'vong1'
RO = sys.argv[1] if len(sys.argv) > 1 else '01-HOP-DONG'
ban = {}
bo_trang = 0
for l in open(RA / f'{RO}.ndjson', encoding='utf-8'):
    if not l.strip(): continue
    r = json.loads(l)
    if r.get('bo_qua'): continue
    phan = []
    for t in r.get('trang', []):
        if t.get('bo_trang'):
            bo_trang += 1; continue
        d = (t.get('chu_dau') or '').strip()
        b = (t.get('chu_bang') or '').strip()
        # nếu hai bản giống hệt (trang không qua Docling) thì chỉ lấy một
        phan.append(d if b == d else (d + '\n' + b))
    if not phan: continue
    ban[r['tep']] = {'chu': '\n'.join(phan), 'ten': r['ten'],
                     'nguon': 'Vision+Docling (vòng 1)', 'tr': r['so_trang']}
pickle.dump(ban, open('/tmp/.hd_ban.pkl', 'wb'))
print(f'{RO}: {len(ban)} tệp → /tmp/.hd_ban.pkl · bỏ {bo_trang} trang PR')
print(f'  tổng chữ: {sum(len(v["chu"]) for v in ban.values()):,} ký tự'.replace(',', '.'))
