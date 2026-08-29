#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""Chấm các PHƯƠNG ÁN PHỐI HỢP. Ghép sẵn đầu ra đã đo, không chạy lại máy."""
import json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from cham_bon_may_20260828 import cham_mot, cac_so, co_so, kd, gon, GOC, RA

G   = json.load(open(RA / 'bo_mau_chuan.json', encoding='utf-8'))
MAY = ['vision', 'docling_ocrmac', 'docling_tess', 'tesseract500', 'dotsocr']
GIAY= {'vision':0.7, 'docling_ocrmac':1.6, 'docling_tess':2.9, 'tesseract500':2.7, 'dotsocr':41.7}
CHU = {}
for m in MAY:
    for l in open(RA / f'{m}.ndjson', encoding='utf-8'):
        r = json.loads(l)
        for t in r['trang']: CHU[(m, r['tep'], t['so'])] = t['chu']

def lay(m, g): return CHU.get((m, g['tep'], g['trang']))

# ── ĐIỀU KIỆN CHUYỂN TẦNG: đo được lúc chạy, KHÔNG dùng đáp án ─────────────
def tu_kiem_dat(chu):
    """Trang tự chứng minh: có ít nhất một dòng thoả a × b = c."""
    if not chu: return False
    for l in re.split(r'[\n\r]|</tr>|<br\s*/?>', chu):
        s = sorted(cac_so(l))
        if len(s) < 3: continue
        for i in range(len(s)):
            for j in range(len(s)):
                if i == j: continue
                t = s[i] * s[j]
                if t > 100 and any(abs(t - c) <= max(1.5, t * 2e-4) for c in s):
                    return True
    return False

def co_bang(chu):
    """Trang có vẻ có bảng hàng — để quyết định có gọi máy nặng không."""
    k = kd(chu or '')
    return bool(re.search(r'don gia|thanh tien|so luong|quantity|unit price|amount', k))

# ── các phương án ───────────────────────────────────────────────────────────
TRUONG_DAU  = ['số chứng từ','ngày','MST bên bán','MST bên mua']
TRUONG_TIEN = ['tổng bằng số','tổng bằng chữ']
TRUONG_BANG = ['tên hàng (≥½ số dòng)','số trong bảng (≥½)','giữ nguyên dòng (≥½)','số dòng đúng']
TAT_CA = TRUONG_DAU + TRUONG_TIEN + TRUONG_BANG

def gop(ket, uu_tien):
    """ket: {máy: dict trường→bool}. uu_tien: {nhóm trường: [máy theo thứ tự]}"""
    ra = {}
    for t in TAT_CA:
        nhom = TRUONG_DAU if t in TRUONG_DAU else (TRUONG_TIEN if t in TRUONG_TIEN else TRUONG_BANG)
        khoa = 'dau' if nhom is TRUONG_DAU else ('tien' if nhom is TRUONG_TIEN else 'bang')
        gia = None
        for m in uu_tien[khoa]:
            v = ket.get(m, {}).get(t)
            if v is not None:
                gia = v
                if v: break          # máy nào đúng trước thì lấy
        ra[t] = gia
    return ra

def chay_pa(ten, mo_ta, chon):
    """chon(g, ket_may) → (dict trường→bool, danh sách máy đã gọi)"""
    diem = {t: [0,0] for t in TAT_CA}
    tong_giay = 0.0; goi = {m:0 for m in MAY}; can_nguoi = 0
    for g in G:
        ket = {m: cham_mot(g, lay(m,g)) for m in MAY if lay(m,g) is not None}
        r, dung = chon(g, ket)
        for m in dung: goi[m] += 1; tong_giay += GIAY[m]
        for t in TAT_CA:
            if r.get(t) is not None:
                diem[t][1] += 1; diem[t][0] += bool(r[t])
        # cần người: trang có bảng mà không giữ được dòng
        if r.get('giữ nguyên dòng (≥½)') is False: can_nguoi += 1
    a = sum(v[0] for v in diem.values()); b = sum(v[1] for v in diem.values())
    return {'ten':ten,'mo_ta':mo_ta,'dung':a,'ap_dung':b,'ty_le':round(100*a/b,1),
            'giay':round(tong_giay,1),'giay_moi_trang':round(tong_giay/len(G),1),
            'goi':{k:v for k,v in goi.items() if v},'can_nguoi':can_nguoi,'chi_tiet':diem}

UT_V  = {'dau':['vision'],'tien':['vision'],'bang':['vision']}
def pa_don(m): return lambda g,k: (k.get(m,{}), [m] if m in k else [])

def pa_A(g, k):                                   # rẻ trước — đắt sau, có bậc thang
    dung = ['vision']
    if tu_kiem_dat(lay('vision',g)):
        return gop(k, {'dau':['vision'],'tien':['vision'],'bang':['vision']}), dung
    dung.append('docling_ocrmac')
    if tu_kiem_dat(lay('docling_ocrmac',g)):
        return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                       'bang':['docling_ocrmac','vision']}), dung
    dung.append('dotsocr')
    return gop(k, {'dau':['vision','docling_ocrmac','dotsocr'],'tien':['vision','docling_ocrmac','dotsocr'],
                   'bang':['dotsocr','docling_ocrmac','vision']}), dung

def pa_B(g, k):                                   # luôn chạy Vision + Docling, chia việc theo thế mạnh
    return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                   'bang':['docling_ocrmac','vision']}), ['vision','docling_ocrmac']

def pa_C(g, k):                                   # B, thêm dots phân xử khi hai máy bất đồng về SỐ
    dung = ['vision','docling_ocrmac']
    sv, sd = cac_so(lay('vision',g) or ''), cac_so(lay('docling_ocrmac',g) or '')
    lech = len(sv ^ sd) > 0.25 * max(1, len(sv | sd))
    ut = {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],'bang':['docling_ocrmac','vision']}
    if lech and 'dotsocr' in k:
        dung.append('dotsocr')
        ut = {'dau':['vision','docling_ocrmac','dotsocr'],'tien':['vision','dotsocr','docling_ocrmac'],
              'bang':['dotsocr','docling_ocrmac','vision']}
    return gop(k, ut), dung

def pa_D(g, k):                                   # chia theo loại giấy
    v = lay('vision',g)
    if not co_bang(v):
        return gop(k, UT_V), ['vision']
    return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                   'bang':['docling_ocrmac','vision']}), ['vision','docling_ocrmac']

def pa_E(g, k):                                   # dots đi đầu cho trang có bảng
    v = lay('vision',g); dung = ['vision']
    if co_bang(v) and 'dotsocr' in k:
        dung.append('dotsocr')
        return gop(k, {'dau':['vision','dotsocr'],'tien':['vision','dotsocr'],
                       'bang':['dotsocr','vision']}), dung
    return gop(k, UT_V), dung

def pa_F(g, k):                                   # F: Vision đầu + dots CHỈ khi Vision không tự kiểm được
    v = lay('vision',g); dung = ['vision']
    if co_bang(v) and not tu_kiem_dat(v) and 'dotsocr' in k:
        dung.append('dotsocr')
        return gop(k, {'dau':['vision','dotsocr'],'tien':['vision','dotsocr'],
                       'bang':['dotsocr','vision']}), dung
    if co_bang(v):
        dung.append('docling_ocrmac')
        return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                       'bang':['docling_ocrmac','vision']}), dung
    return gop(k, UT_V), dung

def pa_G(g, k):     # G: Vision + Docling; dots CHỈ khi bảng của DOCLING không tự kiểm được
    v = lay('vision',g); dung=['vision']
    if not co_bang(v):
        return gop(k, UT_V), dung
    dung.append('docling_ocrmac')
    d = lay('docling_ocrmac',g)
    if tu_kiem_dat(d):
        return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                       'bang':['docling_ocrmac','vision']}), dung
    if 'dotsocr' in k:
        dung.append('dotsocr')
        return gop(k, {'dau':['vision','docling_ocrmac','dotsocr'],'tien':['vision','dotsocr','docling_ocrmac'],
                       'bang':['dotsocr','docling_ocrmac','vision']}), dung
    return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                   'bang':['docling_ocrmac','vision']}), dung

def pa_H(g, k):     # H: như G nhưng chạy dots SONG SONG với việc lấy đầu chứng từ từ Vision
    v = lay('vision',g); dung=['vision']
    if not co_bang(v):
        return gop(k, UT_V), dung
    dung.append('docling_ocrmac')
    d = lay('docling_ocrmac',g)
    hong = (not tu_kiem_dat(d)) or (not tu_kiem_dat(v))
    if hong and 'dotsocr' in k:
        dung.append('dotsocr')
        return gop(k, {'dau':['vision','docling_ocrmac','dotsocr'],'tien':['vision','dotsocr','docling_ocrmac'],
                       'bang':['dotsocr','docling_ocrmac','vision']}), dung
    return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                   'bang':['docling_ocrmac','vision']}), dung

import pymupdf as _pm
_ngang={}
def nam_ngang(g):
    k=(g['tep'],g['trang'])
    if k not in _ngang:
        d=_pm.open(g['tep']); r=d[g['trang']-1].rect; d.close()
        _ngang[k]= r.width > r.height
    return _ngang[k]

def pa_I(g, k):
    """I — dots CHỈ ở hai dấu hiệu đo được lúc chạy:
       (1) trang NẰM NGANG   (2) Docling ra ít chữ bất thường so với Vision."""
    v=lay('vision',g); dung=['vision']
    if not co_bang(v): return gop(k, UT_V), dung
    dung.append('docling_ocrmac'); d=lay('docling_ocrmac',g) or ''
    doc_vo = len(d) < 0.6*max(1,len(v or ''))
    if (nam_ngang(g) or doc_vo) and 'dotsocr' in k:
        dung.append('dotsocr')
        return gop(k, {'dau':['vision','dotsocr','docling_ocrmac'],'tien':['vision','dotsocr','docling_ocrmac'],
                       'bang':['dotsocr','docling_ocrmac','vision']}), dung
    return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                   'bang':['docling_ocrmac','vision']}), dung

def pa_J(g, k):
    """J — I cộng thêm: chứng từ CHỈ MỘT DÒNG theo Docling cũng đưa dots."""
    v=lay('vision',g); dung=['vision']
    if not co_bang(v): return gop(k, UT_V), dung
    dung.append('docling_ocrmac'); d=lay('docling_ocrmac',g) or ''
    doc_vo = len(d) < 0.6*max(1,len(v or ''))
    it_dong = d.count('|') < 40 and d.lower().count('<tr') < 4
    if (nam_ngang(g) or doc_vo or it_dong) and 'dotsocr' in k:
        dung.append('dotsocr')
        return gop(k, {'dau':['vision','dotsocr','docling_ocrmac'],'tien':['vision','dotsocr','docling_ocrmac'],
                       'bang':['dotsocr','docling_ocrmac','vision']}), dung
    return gop(k, {'dau':['vision','docling_ocrmac'],'tien':['vision','docling_ocrmac'],
                   'bang':['docling_ocrmac','vision']}), dung

PA = [('vision đơn','chỉ Apple Vision',pa_don('vision')),
      ('docling+ocrmac đơn','chỉ Docling nền Vision',pa_don('docling_ocrmac')),
      ('dots.ocr đơn','chỉ dots.ocr',pa_don('dotsocr')),
      ('tesseract500 đơn','bản đang dùng — làm mốc',pa_don('tesseract500')),
      ('A. bậc thang','Vision → hỏng tự kiểm → Docling → vẫn hỏng → dots',pa_A),
      ('B. Vision+Docling','luôn chạy cả hai, đầu lấy Vision, bảng lấy Docling',pa_B),
      ('C. bỏ phiếu + dots xử','B, dots phân xử khi hai máy lệch số',pa_C),
      ('D. chia loại giấy','không bảng → Vision; có bảng → Vision+Docling',pa_D),
      ('E. dots cho mọi bảng','Vision đầu + dots cho mọi trang có bảng',pa_E),
      ('F. dots chỉ khi cần','Vision đầu; bảng tự kiểm được → Docling; không → dots',pa_F),
      ('G. dots vá chỗ Docling vỡ','Vision+Docling; dots CHỈ khi bảng Docling không tự kiểm được',pa_G),
      ('H. G nới điều kiện','như G, gọi dots khi Vision HOẶC Docling không tự kiểm được',pa_H),
      ('I. dots theo dấu hiệu','dots khi trang NẰM NGANG hoặc Docling ra ít chữ bất thường',pa_I),
      ('J. I + chứng từ ít dòng','như I, thêm: bảng Docling dưới 4 dòng cũng đưa dots',pa_J)]

kq = [chay_pa(t,m,f) for t,m,f in PA]
json.dump(kq, open(RA/'phuong_an.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"{'PHƯƠNG ÁN':22s}{'ĐÚNG':>9s}{'%':>7s}{'s/trang':>9s}{'cần người':>11s}   MÁY ĐÃ GỌI")
print('─'*104)
for r in sorted(kq, key=lambda x:(-x['ty_le'], x['giay'])):
    g = ' '.join(f"{k.replace('docling_','D+').replace('tesseract500','tess').replace('dotsocr','dots')}×{v}"
                 for k,v in r['goi'].items())
    print(f"{r['ten']:22s}{r['dung']:>4}/{r['ap_dung']:<4}{r['ty_le']:>6.1f}%{r['giay_moi_trang']:>9.1f}"
          f"{r['can_nguoi']:>11}   {g}")
print('\n(s/trang = trung bình trên 16 chứng từ mẫu; cần người = trang có bảng mà không giữ được dòng)')
