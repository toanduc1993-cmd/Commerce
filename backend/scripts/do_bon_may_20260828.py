#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""Đo 5 máy OCR trên cùng một bộ mẫu. Mỗi máy chạy riêng, một luồng, có hạn giờ.
   Dùng: python3.11 do_bon_may_20260828.py <may>
   may = vision | docling_ocrmac | docling_tess | tesseract500 | dotsocr
"""
import os, sys, json, time, signal, tempfile
from pathlib import Path

MAY = sys.argv[1] if len(sys.argv) > 1 else ''
HAN_GIO_TRANG = int(os.environ.get('HAN_GIO_TRANG', '180'))   # giây / trang
TRANG_TOI_DA  = int(os.environ.get('TRANG_TOI_DA', '99'))

# ── chặn tràn luồng: mọi máy nặng chạy 1 luồng ──────────────────────────────
for _b in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS',
           'NUMEXPR_NUM_THREADS','VECLIB_MAXIMUM_THREADS','TOKENIZERS_PARALLELISM'):
    os.environ.setdefault(_b, '1')
try: os.nice(10)
except Exception: pass

GOC = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/VẬT TƯ/backend/data/ocr-lam-viec')
RA  = GOC / 'do-4-may'
RA.mkdir(exist_ok=True)
MAU = json.load(open(GOC / 'bo_mau_ds.json', encoding='utf-8'))

class HetGio(Exception): pass
def _chuong(sig, frm): raise HetGio()
signal.signal(signal.SIGALRM, _chuong)

# ── kết xuất trang thành ảnh, dùng chung cho mọi máy ────────────────────────
import pymupdf
def anh_trang(tep, so_trang, dpi):
    d = pymupdf.open(tep)
    tr = d[so_trang]
    pm = tr.get_pixmap(dpi=dpi)
    p = Path(tempfile.gettempdir()) / f'ibshi_do_{os.getpid()}_{so_trang}.png'
    pm.save(p)
    d.close()
    return p

# ── từng máy ────────────────────────────────────────────────────────────────
def m_vision(tep, i):
    from ocrmac import ocrmac
    p = anh_trang(tep, i, 200)
    try:
        kq = ocrmac.OCR(str(p), language_preference=['vi-VT','en-US'],
                        recognition_level='accurate').recognize()
        return '\n'.join(t for t, _c, _b in kq)
    finally: p.unlink(missing_ok=True)

def m_tesseract500(tep, i):
    import pytesseract
    from PIL import Image
    p = anh_trang(tep, i, 500)
    try:
        return pytesseract.image_to_string(Image.open(p), lang='vie+eng')
    finally: p.unlink(missing_ok=True)

_conv = {}
def _docling(backend):
    if backend in _conv: return _conv[backend]
    from docling.document_converter import DocumentConverter, PdfFormatOption
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import (PdfPipelineOptions, OcrMacOptions,
                                                    TesseractCliOcrOptions)
    o = PdfPipelineOptions()
    o.do_ocr = True; o.do_table_structure = True
    o.table_structure_options.do_cell_matching = True
    o.ocr_options = (OcrMacOptions(lang=['vi-VT','en-US'], force_full_page_ocr=True)
                     if backend == 'ocrmac'
                     else TesseractCliOcrOptions(lang=['vie','eng'], force_full_page_ocr=True))
    c = DocumentConverter(format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=o)})
    _conv[backend] = c
    return c

def _docling_trang(tep, backend, i):
    """Docling chạy TỪNG TRANG — để so sánh công bằng với Vision/tesseract."""
    r = _docling(backend).convert(tep, page_range=(i + 1, i + 1))
    doc = r.document
    return doc.export_to_markdown(), len(doc.tables)

_dots = {}
def m_dotsocr(tep, i):
    if not _dots:
        from mlx_vlm import load
        from mlx_vlm.prompt_utils import apply_chat_template
        mo, xl = load('mlx-community/dots.ocr-4bit', trust_remote_code=True)
        _dots.update(mo=mo, xl=xl, tpl=apply_chat_template)
    from mlx_vlm import generate
    p = anh_trang(tep, i, 200)
    try:
        cfg = _dots['mo'].config
        nhac = ('Trích xuất toàn bộ nội dung trang này. Bảng xuất ra dạng HTML, '
                'giữ đúng rowspan/colspan. Giữ nguyên dấu tiếng Việt.')
        vb = _dots['tpl'](_dots['xl'], cfg, nhac, num_images=1)
        out = generate(_dots['mo'], _dots['xl'], vb, [str(p)], max_tokens=3000, verbose=False)
        return out.text if hasattr(out, 'text') else str(out)
    finally: p.unlink(missing_ok=True)

MAY_TRANG = {'vision': m_vision, 'tesseract500': m_tesseract500, 'dotsocr': m_dotsocr}
MAY_TEP   = {'docling_ocrmac': 'ocrmac', 'docling_tess': 'tesseract'}
DOCLING   = set(MAY_TEP)

def main():
    if MAY not in MAY_TRANG and MAY not in MAY_TEP:
        print('máy phải là:', ', '.join(list(MAY_TRANG) + list(MAY_TEP))); sys.exit(1)
    dich = RA / f'{MAY}.ndjson'
    xong = set()
    if dich.exists():
        for l in open(dich, encoding='utf-8'):
            try: xong.add(json.loads(l)['ten'])
            except Exception: pass
    nk = open(RA / f'nhat_ky_{MAY}.log', 'a', encoding='utf-8')
    def ghi(s):
        print(s, flush=True); nk.write(s + '\n'); nk.flush()
    ghi(f'\n===== {MAY} · {time.strftime("%H:%M:%S")} · đã xong {len(xong)}/{len(MAU)} =====')
    t0 = time.time()
    with open(dich, 'a', encoding='utf-8') as f:
        for k, m in enumerate(MAU, 1):
            if m['ten'] in xong: continue
            tep = m['tep']; n_tr = min(m.get('trang') or 1, TRANG_TOI_DA)
            bg = time.time(); trang = []; loi = None; so_bang = None
            try:
                so_bang = 0 if MAY in DOCLING else None
                for i in range(n_tr):
                    signal.alarm(HAN_GIO_TRANG)
                    try:
                        if MAY in DOCLING:
                            c, nb = _docling_trang(tep, MAY_TEP[MAY], i); so_bang += nb
                        else:
                            c = MAY_TRANG[MAY](tep, i)
                        trang.append({'so': i + 1, 'chu': c})
                    except HetGio: trang.append({'so': i + 1, 'chu': '', 'loi': 'HẾT GIỜ'})
                    finally: signal.alarm(0)
            except HetGio:
                signal.alarm(0); loi = 'HẾT GIỜ CẢ TỆP'
            except Exception as e:
                signal.alarm(0); loi = f'{type(e).__name__}: {e}'[:300]
            gy = round(time.time() - bg, 1)
            kt = sum(len(t['chu']) for t in trang)
            f.write(json.dumps({'ten': m['ten'], 'nhom': m['nhom'], 'tep': tep, 'may': MAY,
                                'so_trang': n_tr, 'giay': gy, 'giay_moi_trang': round(gy / max(n_tr,1), 2),
                                'so_ky_tu': kt, 'so_bang': so_bang, 'loi': loi,
                                'trang': trang}, ensure_ascii=False) + '\n'); f.flush()
            ghi(f'[{k:>2}/{len(MAU)}] {m["ten"][:46]:48s} {n_tr:>2}tr {gy:>7.1f}s '
                f'{gy/max(n_tr,1):>6.1f}s/tr {kt:>7}kt' + (f'  bảng={so_bang}' if so_bang is not None else '')
                + (f'  ⚠ {loi}' if loi else ''))
    ghi(f'XONG {MAY} · {round((time.time()-t0)/60,1)} phút')

if __name__ == '__main__':
    main()
