#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""Đối chiếu tổng SỐ ↔ CHỮ TRONG CÙNG MỘT TRANG.

VÌ SAO
Một tệp là một BỘ HỒ SƠ, không phải một chứng từ. Bộ bóc cũ lấy tổng bằng số ở một chỗ
và dòng "bằng chữ" ở chỗ khác trong cùng tệp rồi so với nhau — hai con số của hai chứng
từ khác nhau. Đo được: 198/507 tệp "LỆCH" lệch trên 10%, trong đó 4 hồ sơ HANOIS lệch
theo đúng tỷ lệ 10/3 — dấu hiệu lỗi hệ thống, không phải OCR đọc sai.
Ví dụ 01-18082026HDKT HANOIS: bảng ghi 935.996.840, dòng bằng chữ của chứng từ KHÁC
trong cùng tệp ghi 280.799.052.

Phép đối chiếu chỉ có nghĩa khi hai con số nằm TRÊN CÙNG MỘT TRANG.
"""
import json, re, sys, unicodedata
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from so_bang_chu import doc_tien

RA = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
RE_SO = re.compile(r'\d[\d.,:;]{0,18}\d|\d')      # KHÔNG cho dấu cách vào lớp ký tự

def so(t):
    t = str(t).strip().replace(' ', '').replace(':', '.').replace(';', '.')
    if not re.fullmatch(r'[\d.,]+', t or ''): return None
    m = re.fullmatch(r'(.*)[.,](\d{1,2})', t)
    if m and re.search(r'[.,]\d{3}', m.group(1) + '.000'): nguyen, le = m.group(1), m.group(2)
    else: nguyen, le = t, ''
    nguyen = re.sub(r'[.,]', '', nguyen)
    if not nguyen.isdigit(): return None
    try: return float(f'{nguyen}.{le}') if le else float(nguyen)
    except ValueError: return None

RX_TONG = (r'(?i)t[oổô]ng\s+c[oộ]ng\s+ti[eề]n[^\n]{0,200}', r'(?i)t[oổô]ng\s+c[oộ]ng[^\n]{0,200}',
           r'(?i)total\s+payment[^\n]{0,200}', r'(?i)t[oổô]ng\s+ti[eề]n[^\n]{0,200}')

def tong_trang(chu):
    for rx in RX_TONG:
        for m in re.finditer(rx, chu):
            cs = [so(x) for x in RE_SO.findall(m.group(0))]
            cs = [x for x in cs if x and x > 1000]
            if cs: return max(cs)
    return None

def chu_trang(chu):
    m = re.search(r'(?i)(?:b[aằ]ng\s+ch[uữ]|amount\s+in\s+words)[^\n]{0,220}', chu)
    if not m: return None, False
    t = doc_tien(m.group(0))
    return (t['so'] if t else None), bool(t and t['le'] is not None)

def main():
    ro = sys.argv[1] if len(sys.argv) > 1 else '01-HOP-DONG'
    dem = {'KHỚP': 0, 'LỆCH': 0, 'CHỈ CÓ BẰNG SỐ': 0, 'CHỈ CÓ BẰNG CHỮ': 0}
    ra = []
    for l in open(RA / 'vong1' / f'{ro}.ndjson', encoding='utf-8'):
        if not l.strip(): continue
        r = json.loads(l)
        if r.get('bo_qua'): continue
        cap = []
        for t in r.get('trang', []):
            if t.get('bo_trang'): continue
            c = ((t.get('chu_dau') or '') + '\n' + (t.get('chu_bang') or ''))
            a = tong_trang(c); b, le = chu_trang(c)
            if a is None and b is None: continue
            ds = 0.011 if le else 1
            kq = ('CHỈ CÓ BẰNG SỐ' if b is None else 'CHỈ CÓ BẰNG CHỮ' if a is None
                  else 'KHỚP' if abs(a - b) <= ds else 'LỆCH')
            dem[kq] += 1
            cap.append({'trang': t['trang'], 'bang_so': a, 'bang_chu': b, 'kq': kq})
        if cap: ra.append({'tep': r['tep'], 'ten': r['ten'], 'cap': cap})
    (RA / f'doi_chieu_trang_{ro}.json').write_text(
        json.dumps(ra, ensure_ascii=False, indent=1), encoding='utf-8')
    tong = sum(dem.values())
    print(f'═══ ĐỐI CHIẾU THEO TRANG · {ro} ═══')
    print(f'  {len(ra)} tệp có ít nhất một trang đối chiếu được · {tong} cặp số↔chữ\n')
    for k in ('KHỚP', 'LỆCH', 'CHỈ CÓ BẰNG SỐ', 'CHỈ CÓ BẰNG CHỮ'):
        print(f'  {dem[k]:>5}  {k:18s} {100*dem[k]//max(tong,1):>3}%')
    kc = dem['KHỚP'] + dem['LỆCH']
    if kc: print(f'\n  → trong {kc} cặp có ĐỦ CẢ HAI: {100*dem["KHỚP"]//kc}% KHỚP')

if __name__ == '__main__': main()
