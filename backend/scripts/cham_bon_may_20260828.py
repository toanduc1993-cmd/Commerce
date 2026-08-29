#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""Chấm điểm các máy OCR theo bộ mẫu chuẩn gõ tay. KHÔNG chấm bằng số ký tự."""
import json, re, unicodedata, sys
from pathlib import Path
GOC = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/VẬT TƯ/backend/data/ocr-lam-viec')
RA  = GOC / 'do-4-may'

def kd(s):
    s = (s or '').replace('Đ','D').replace('đ','d')
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower()

def gon(s):
    """bỏ mọi thứ không phải chữ/số — để so tên hàng, số hợp đồng không bị dấu cách phá"""
    return re.sub(r'[^a-z0-9]', '', kd(s))

def cac_so(t):
    """mọi con số trong văn bản, chuẩn hoá về float. Chấp cả 1.771,0 lẫn 52,105 lẫn 17818.18"""
    ra = set()
    for m in re.finditer(r'\d[\d.,]{0,20}\d|\d', t or ''):
        s = m.group()
        for bien in (s.replace('.','').replace(',','.'),      # 1.771,0 → 1771.0
                     s.replace(',',''),                        # 52,105  → 52105
                     s.replace('.','').replace(',','')):       # bỏ hết dấu
            try:
                v = float(bien)
                ra.add(round(v, 2))
                if v == int(v): ra.add(float(int(v)))
            except ValueError: pass
    return ra

def co_so(tap, x, dung_sai=0.01):
    if x is None: return None
    x = float(x)
    return any(abs(v - x) <= max(dung_sai, abs(x) * 1e-6) for v in tap)

def cham_mot(g, chu):
    """trả về dict trường → True/False/None(không áp dụng)"""
    k, so = kd(chu), cac_so(chu)
    gg = gon(chu)
    r = {}
    r['số chứng từ'] = (gon(g['so']) in gg) if g.get('so') else None
    if g.get('ngay'):
        # chấp mọi cách viết: 18/6/2026 · 18/06/2026 · ngày 18 tháng 6 năm 2026 · 18-6-26
        d = re.findall(r'\d+', g['ngay'])
        if len(d) >= 3:
            ng, th, nm = d[0], d[1], d[2]
            bien = set()
            for a in {ng, ng.lstrip('0'), ng.zfill(2)}:
                for b in {th, th.lstrip('0'), th.zfill(2)}:
                    for c in {nm, nm[-2:]}:
                        bien.add(a + b + c)
            so_chu = re.sub(r'[^0-9]', '', chu or '')
            r['ngày'] = any(b in so_chu for b in bien)
        else: r['ngày'] = None
    else: r['ngày'] = None
    for nhan, khoa in (('MST bên bán','mst_ban'), ('MST bên mua','mst_mua')):
        v = g.get(khoa)
        r[nhan] = (re.sub(r'\D','',v) in re.sub(r'\D','',chu)) if v else None
    r['tổng bằng số'] = co_so(so, g['tong_so']) if g.get('tong_so') is not None else None
    if g.get('tong_chu'):
        loi = [w for w in kd(g['tong_chu']).split() if len(w) > 2][:6]
        r['tổng bằng chữ'] = sum(w in k for w in loi) >= max(1, len(loi) - 1)
    else: r['tổng bằng chữ'] = None
    dong = g.get('dong') or []
    if dong:
        ten_ok = sum(1 for d in dong if gon(str(d[0]))[:18] and gon(str(d[0]))[:18] in gg)
        r['tên hàng (≥½ số dòng)'] = ten_ok >= (len(dong) + 1) // 2
        r['_ten_dung'] = ten_ok; r['_ten_tong'] = len(dong)
        cs = [x for d in dong for x in d[1:] if isinstance(x, (int, float))]
        so_ok = sum(1 for x in cs if co_so(so, x))
        r['số trong bảng (≥½)'] = so_ok >= (len(cs) + 1) // 2 if cs else None
        r['_so_dung'] = so_ok; r['_so_tong'] = len(cs)
    else:
        r['tên hàng (≥½ số dòng)'] = None; r['số trong bảng (≥½)'] = None
    # ── thước GIỮ NGUYÊN DÒNG: tên hàng và số của nó có cùng một dòng đầu ra không ──
    if dong and any(any(isinstance(x,(int,float)) for x in d[1:]) for d in dong):
        dl = [l for l in re.split(r'[\n\r]|</tr>|<br\s*/?>', chu or '') if l.strip()]
        nguyen = 0; xet = 0
        for d in dong:
            cs = [x for x in d[1:] if isinstance(x,(int,float))]
            if not cs: continue
            xet += 1
            khoa = gon(str(d[0]))[:18]
            if not khoa: continue
            for l in dl:
                if khoa in gon(l):
                    sl = cac_so(l)
                    if sum(1 for x in cs if co_so(sl,x)) >= max(1,(len(cs)+1)//2):
                        nguyen += 1
                    break
        r['giữ nguyên dòng (≥½)'] = (nguyen >= (xet+1)//2) if xet else None
        r['_nguyen'] = nguyen; r['_nguyen_tong'] = xet
    else:
        r['giữ nguyên dòng (≥½)'] = None
    r['số dòng đúng'] = None
    if g.get('so_dong'):
        r['số dòng đúng'] = (r.get('_ten_dung', 0) == g['so_dong'])
    return r

def main():
    G = json.load(open(RA / 'bo_mau_chuan.json', encoding='utf-8'))
    MAY = [p.stem for p in RA.glob('*.ndjson') if not p.stem.startswith('THU_')]
    kq = {}
    for may in MAY:
        d = {}
        for l in open(RA / f'{may}.ndjson', encoding='utf-8'):
            r = json.loads(l)
            for t in r['trang']:                      # khoá theo (tệp, trang) — một tệp có nhiều chứng từ
                d[(r['tep'], t['so'])] = (r, t)
        kq[may] = d
    TRUONG = ['số chứng từ','ngày','MST bên bán','MST bên mua','tổng bằng số','tổng bằng chữ',
              'tên hàng (≥½ số dòng)','số trong bảng (≥½)','giữ nguyên dòng (≥½)','số dòng đúng']
    bang = {}
    for may in MAY:
        bang[may] = {t: [0,0] for t in TRUONG}          # [đúng, áp dụng]
        bang[may]['_chi_tiet'] = {}
        for g in G:
            got = kq[may].get((g['tep'], g['trang']))
            if not got: continue
            r, tr = got
            c = cham_mot(g, tr['chu'])
            bang[may]['_chi_tiet'][g['ma']] = c
            for t in TRUONG:
                if c.get(t) is not None:
                    bang[may][t][1] += 1
                    bang[may][t][0] += bool(c[t])
    json.dump(bang, open(RA / 'diem.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
    # in bảng
    w = max(len(m) for m in MAY) + 2
    print('\n' + 'TRƯỜNG'.ljust(24) + ''.join(m.ljust(w) for m in MAY))
    print('─' * (24 + w*len(MAY)))
    for t in TRUONG:
        d = t.ljust(24)
        for m in MAY:
            a,b = bang[m][t]
            d += (f'{a}/{b}' if b else '—').ljust(w)
        print(d)
    print('─' * (24 + w*len(MAY)))
    d = 'TỔNG'.ljust(24)
    for m in MAY:
        a = sum(bang[m][t][0] for t in TRUONG); b = sum(bang[m][t][1] for t in TRUONG)
        d += f'{a}/{b}'.ljust(w)
    print(d)
    # thời gian
    d = 'giây/trang (trung vị)'.ljust(24)
    for m in MAY:
        gs = sorted(r['giay_moi_trang'] for r, _t in kq[m].values() if r.get('giay_moi_trang'))
        d += (f'{gs[len(gs)//2]:.1f}' if gs else '—').ljust(w)
    print(d)
    d = 'số tệp đo được'.ljust(24)
    for m in MAY: d += f"{len({t for t,_ in kq[m]})}".ljust(w)
    print(d)
    # dòng giữ nguyên — đếm THÔ trên tổng 42 dòng đáp án
    d = 'dòng giữ nguyên (/42)'.ljust(24)
    for m in MAY:
        a = sum(c.get('_nguyen',0) for c in bang[m]['_chi_tiet'].values())
        b = sum(c.get('_nguyen_tong',0) for c in bang[m]['_chi_tiet'].values())
        d += f'{a}/{b}'.ljust(w)
    print(d)
    d = 'tên hàng đúng (thô)'.ljust(24)
    for m in MAY:
        a = sum(c.get('_ten_dung',0) for c in bang[m]['_chi_tiet'].values())
        b = sum(c.get('_ten_tong',0) for c in bang[m]['_chi_tiet'].values())
        d += f'{a}/{b}'.ljust(w)
    print(d)
    d = 'số trong bảng (thô)'.ljust(24)
    for m in MAY:
        a = sum(c.get('_so_dung',0) for c in bang[m]['_chi_tiet'].values())
        b = sum(c.get('_so_tong',0) for c in bang[m]['_chi_tiet'].values())
        d += f'{a}/{b}'.ljust(w)
    print(d)

if __name__ == '__main__': main()
