#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""
BỘ OCR PHỐI HỢP — dựng theo số đo ngày 28/08/2026 trên 16 chứng từ gõ tay.

  Tầng 0  chữ nhúng      0s      lấy được thì thôi, không OCR
  Tầng 1  Apple Vision   0,7s    ĐẦU chứng từ: số · ngày · MST · tổng · bằng chữ   (12/12 · 12/12 · 10/10)
  Tầng 2  Docling+ocrmac 1,6s    BẢNG hàng hoá: ghép dòng–cột                       (26/42 dòng nguyên)
  Tầng 3  dots.ocr       41,7s   VỚT bảng — chạy VÒNG 2 riêng, không chen vòng 1    (39/42 dòng nguyên)

Vòng 1 (mặc định) = tầng 0+1+2  → 90,2% · 2,3 s/trang
Vòng 2 (--vot)    = tầng 3 cho các trang vòng 1 gắn cờ → 96,1%

  python3.11 ocr_phoi_hop_20260829.py <thư mục|tệp> [--vot] [--gioi-han N]
"""
import os, sys, json, time, signal, tempfile, argparse, re, unicodedata
from pathlib import Path

for _b in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS',
           'NUMEXPR_NUM_THREADS','VECLIB_MAXIMUM_THREADS','TOKENIZERS_PARALLELISM'):
    os.environ.setdefault(_b, '1')          # máy nặng chạy MỘT luồng
try: os.nice(10)
except Exception: pass

HAN_TRANG = int(os.environ.get('HAN_GIO_TRANG', '180'))   # hạn giờ TỪNG TRANG — đã từng treo vô hạn
class HetGio(Exception): pass
signal.signal(signal.SIGALRM, lambda s, f: (_ for _ in ()).throw(HetGio()))

def kd(s):
    s = (s or '').replace('Đ','D').replace('đ','d')
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower()

RE_BANG  = re.compile(r'don gia|thanh tien|so luong|quantity|unit price|amount|q\.?ty')
RE_SO    = re.compile(r'\d[\d.,]{0,20}\d|\d')      # KHÔNG cho dấu cách vào lớp ký tự này

def cac_so(t):
    ra = set()
    for m in RE_SO.finditer(t or ''):
        s = m.group()
        for b in (s.replace('.','').replace(',','.'), s.replace(',',''), s.replace('.','').replace(',','')):
            try:
                v = float(b); ra.add(round(v,2))
                if v == int(v): ra.add(float(int(v)))
            except ValueError: pass
    return ra

def tu_kiem(chu):
    """Trang tự chứng minh: có dòng nào thoả SL × đơn giá = thành tiền không."""
    for l in re.split(r'[\n\r]|</tr>|<br\s*/?>', chu or ''):
        s = sorted(cac_so(l))
        if len(s) < 3: continue
        for i in range(len(s)):
            for j in range(i+1, len(s)):
                t = s[i]*s[j]
                if t > 100 and any(abs(t-c) <= max(1.5, t*2e-4) for c in s): return True
    return False

# ── tầng 0 ──────────────────────────────────────────────────────────────────
import pymupdf
def t0_chu_nhung(tep, i):
    d = pymupdf.open(tep); c = d[i].get_text(); d.close()
    return c if len(c.strip()) > 120 else None

def anh(tep, i, dpi):
    d = pymupdf.open(tep); pm = d[i].get_pixmap(dpi=dpi); d.close()
    p = Path(tempfile.gettempdir()) / f'ibshi_ph_{os.getpid()}_{i}.png'
    pm.save(p); return p

def nam_ngang(tep, i):
    d = pymupdf.open(tep); r = d[i].rect; d.close(); return r.width > r.height

# ── tầng 1 ──────────────────────────────────────────────────────────────────
def t1_vision(tep, i):
    from ocrmac import ocrmac
    p = anh(tep, i, 200)
    try:
        # 'vi-VT' — mã tiếng Việt của Apple, KHÔNG phải 'vi-VN'
        return '\n'.join(t for t,_c,_b in ocrmac.OCR(str(p), language_preference=['vi-VT','en-US'],
                                                     recognition_level='accurate').recognize())
    finally: p.unlink(missing_ok=True)

# ── tầng 2 ──────────────────────────────────────────────────────────────────
_dl = {}
def t2_docling(tep, i):
    if 'c' not in _dl:
        from docling.document_converter import DocumentConverter, PdfFormatOption
        from docling.datamodel.base_models import InputFormat
        from docling.datamodel.pipeline_options import PdfPipelineOptions, OcrMacOptions
        o = PdfPipelineOptions()
        o.do_ocr = True; o.do_table_structure = True
        o.table_structure_options.do_cell_matching = True
        o.ocr_options = OcrMacOptions(lang=['vi-VT','en-US'], force_full_page_ocr=True)
        _dl['c'] = DocumentConverter(format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=o)})
    doc = _dl['c'].convert(tep, page_range=(i+1, i+1)).document
    return doc.export_to_markdown(), len(doc.tables)

# ── tầng 3 ──────────────────────────────────────────────────────────────────
_do = {}
def t3_dots(tep, i):
    if not _do:
        from mlx_vlm import load
        from mlx_vlm.prompt_utils import apply_chat_template
        m, x = load('mlx-community/dots.ocr-4bit', trust_remote_code=True)
        _do.update(m=m, x=x, tpl=apply_chat_template)
    from mlx_vlm import generate
    p = anh(tep, i, 200)
    try:
        vb = _do['tpl'](_do['x'], _do['m'].config,
                        'Extract the full content of this page. Output tables as HTML with correct '
                        'rowspan/colspan. Preserve Vietnamese diacritics and all digits exactly.', num_images=1)
        o = generate(_do['m'], _do['x'], vb, [str(p)], max_tokens=3000, verbose=False)
        return o.text if hasattr(o,'text') else str(o)
    finally: p.unlink(missing_ok=True)

# ── một trang ───────────────────────────────────────────────────────────────
def lam_trang(tep, i, vot):
    r = {'trang': i+1, 'tang': [], 'co_bang': None, 'tu_kiem': None, 'can_vot': False}
    t = time.time()
    c0 = None
    try:
        signal.alarm(HAN_TRANG); c0 = t0_chu_nhung(tep, i)
    except HetGio: pass
    finally: signal.alarm(0)
    if c0:
        r.update(nguon='chữ nhúng', chu_dau=c0, chu_bang=c0, tang=['0'],
                 co_bang=bool(RE_BANG.search(kd(c0))), tu_kiem=tu_kiem(c0))
        r['giay'] = round(time.time()-t, 1); return r
    try:
        signal.alarm(HAN_TRANG); cv = t1_vision(tep, i); r['tang'].append('1')
    except HetGio: cv = ''; r['loi'] = 'HẾT GIỜ tầng 1'
    except Exception as e: cv = ''; r['loi'] = f'tầng1 {type(e).__name__}'
    finally: signal.alarm(0)
    r['chu_dau'] = cv
    r['co_bang'] = bool(RE_BANG.search(kd(cv)))
    r['nguon'] = 'Vision'
    if r['co_bang']:
        try:
            signal.alarm(HAN_TRANG); cd, nb = t2_docling(tep, i)
            r['tang'].append('2'); r['so_bang'] = nb; r['nguon'] = 'Vision+Docling'
            # Docling vỡ khi ra quá ít chữ so với Vision
            r['chu_bang'] = cd if len(cd) >= 0.6*max(1,len(cv)) else cv
            r['docling_vo'] = len(cd) < 0.6*max(1,len(cv))
        except HetGio: r['chu_bang'] = cv; r['loi'] = 'HẾT GIỜ tầng 2'
        except Exception as e: r['chu_bang'] = cv; r['loi'] = f'tầng2 {type(e).__name__}'
        finally: signal.alarm(0)
        r['tu_kiem'] = tu_kiem(r['chu_bang'])
        # gắn cờ vớt: nằm ngang, Docling vỡ, hoặc bảng không tự kiểm được
        r['can_vot'] = nam_ngang(tep,i) or r.get('docling_vo') or not r['tu_kiem']
    else:
        r['chu_bang'] = cv; r['tu_kiem'] = tu_kiem(cv)
    if vot and r['can_vot']:
        try:
            signal.alarm(HAN_TRANG*2); r['chu_bang'] = t3_dots(tep, i)
            r['tang'].append('3'); r['nguon'] += '+dots'; r['can_vot'] = False
            r['tu_kiem'] = tu_kiem(r['chu_bang'])
        except HetGio: r['loi'] = 'HẾT GIỜ tầng 3'
        except Exception as e: r['loi'] = f'tầng3 {type(e).__name__}'
        finally: signal.alarm(0)
    r['giay'] = round(time.time()-t, 1)
    return r

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('duong_dan'); ap.add_argument('--vot', action='store_true')
    ap.add_argument('--ra', default=None); ap.add_argument('--gioi-han', type=int, default=0)
    a = ap.parse_args()
    p = Path(a.duong_dan)
    ds = sorted(p.rglob('*.pdf')) if p.is_dir() else [p]
    if a.gioi_han: ds = ds[:a.gioi_han]
    dich = Path(a.ra) if a.ra else p.parent / f'ocr_phoi_hop{"_vot" if a.vot else ""}.ndjson'
    xong = set()
    if dich.exists():
        for l in open(dich, encoding='utf-8'):
            try: xong.add(json.loads(l)['tep'])
            except Exception: pass
    nk = open(str(dich).replace('.ndjson','.log'), 'a', encoding='utf-8')
    def ghi(s):
        print(s, flush=True); nk.write(s+'\n'); nk.flush()
    ghi(f'\n===== {"VÒNG 2 (vớt dots)" if a.vot else "VÒNG 1"} · {time.strftime("%d/%m %H:%M")} · '
        f'{len(ds)-len(xong & {str(x) for x in ds})}/{len(ds)} tệp còn lại =====')
    t0 = time.time()
    with open(dich, 'a', encoding='utf-8') as f:
        for k, tep in enumerate(ds, 1):
            if str(tep) in xong: continue
            try:
                d = pymupdf.open(tep); n = d.page_count; d.close()
            except Exception as e:
                ghi(f'[{k}/{len(ds)}] ✗ mở không được: {tep.name} — {e}'); continue
            bg = time.time(); tr = [lam_trang(str(tep), i, a.vot) for i in range(n)]
            gy = round(time.time()-bg, 1)
            vot = sum(1 for x in tr if x['can_vot'])
            f.write(json.dumps({'tep': str(tep), 'ten': tep.name, 'so_trang': n, 'giay': gy,
                                'giay_moi_trang': round(gy/max(n,1),2),
                                'trang_co_bang': sum(1 for x in tr if x['co_bang']),
                                'trang_tu_kiem_dat': sum(1 for x in tr if x['tu_kiem']),
                                'trang_can_vot': vot, 'trang': tr}, ensure_ascii=False)+'\n'); f.flush()
            ghi(f'[{k:>4}/{len(ds)}] {tep.name[:44]:46s} {n:>3}tr {gy:>7.1f}s {gy/max(n,1):>5.1f}s/tr '
                f'bảng={sum(1 for x in tr if x["co_bang"]):>2} tự kiểm={sum(1 for x in tr if x["tu_kiem"]):>2}'
                + (f'  ⚑ cần vớt {vot}' if vot else ''))
    ghi(f'XONG · {round((time.time()-t0)/60,1)} phút · kết quả: {dich}')

if __name__ == '__main__': main()
