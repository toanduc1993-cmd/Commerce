#!/usr/bin/env python3
"""
lay_chu_nhung_20260828.py — lấy chữ có sẵn trong tệp, KHÔNG dùng OCR.

BẬC RẺ NHẤT trong thiết kế của OCRP: tệp nào đã có chữ nhúng thì đọc thẳng, ~0 giây,
0 CPU, 0 token. Chỉ tệp nào không có chữ mới đẩy sang bậc tesseract.
Đợt trước bậc này gỡ được 55/143 tệp trong 3,1 giây.

Dùng chung cho mọi rổ hồ sơ của chị Ngần — dựng một lần, chạy nhiều nơi:
    01-HOP-DONG · 03-DON-HANG-PO · 04-YEU-CAU-MUA-PR · 10-THANH-TOAN …

LỌC DỰ ÁN CHO ĐÚNG: "A090-2022" là SỐ HIỆU TÀI LIỆU, không phải dự án 090. Không gỡ
tiền tố ấy ra trước khi dò thì 275/1.556 tệp bị nhận nhầm — đã đo.

    python3 lay_chu_nhung_20260828.py --ro 04-YEU-CAU-MUA-PR --ra pr_chu_nhung.ndjson
"""
import argparse, json, os, re, sys, traceback
from pathlib import Path

GOC = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
           '/IBSHI/00-RAW/MUA-HANG/tu-synology')
TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

RE_SOHIEU = re.compile(r'\bA\d{3}\s*-\s*\d{4}', re.I)
RE_DA = re.compile(r'(?<![A-Za-z0-9])(?:\d{2}\s*-\s*[A-Z]{3}\s*-\s*[A-Z]\s*-\s*)?(090|095)(?![0-9])', re.I)

def du_an_cua(ten):
    """Mã dự án suy từ TÊN TỆP, sau khi gỡ số hiệu tài liệu."""
    return sorted({m.group(1) for m in RE_DA.finditer(RE_SOHIEU.sub(' ', ten))})

def tu_xlsx(p):
    import openpyxl
    wb = openpyxl.load_workbook(p, data_only=True, read_only=True)
    ra = []
    for ws in wb.worksheets:
        ra.append(f'### SHEET: {ws.title}')
        for r in ws.iter_rows(values_only=True):
            o = [str(c).strip() for c in r if c is not None and str(c).strip()]
            if o: ra.append(' | '.join(o))
    wb.close()
    return '\n'.join(ra)

def tu_xls(p):
    import xlrd
    wb = xlrd.open_workbook(p)
    ra = []
    for ws in wb.sheets():
        ra.append(f'### SHEET: {ws.name}')
        for i in range(ws.nrows):
            o = [str(c.value).strip() for c in ws.row(i) if str(c.value).strip()]
            if o: ra.append(' | '.join(o))
    return '\n'.join(ra)

def tu_docx(p):
    import docx
    d = docx.Document(p)
    ra = [x.text for x in d.paragraphs if x.text.strip()]
    for t in d.tables:
        ra.append('### BẢNG')
        for r in t.rows:
            o = [c.text.strip() for c in r.cells if c.text.strip()]
            if o: ra.append(' | '.join(o))
    return '\n'.join(ra)

def tu_pdf(p):
    import pdfplumber
    ra = []
    with pdfplumber.open(p) as f:
        for tr in f.pages:
            ra.append(tr.extract_text() or '')
    return '\n'.join(ra)

DOC = {'.xlsx': tu_xlsx, '.xlsm': tu_xlsx, '.xls': tu_xls,
       '.docx': tu_docx, '.pdf': tu_pdf}

def main():
    a = argparse.ArgumentParser()
    a.add_argument('--ro', required=True, help='tên rổ, vd 04-YEU-CAU-MUA-PR')
    a.add_argument('--ra', required=True)
    a.add_argument('--nguong', type=int, default=200,
                   help='dưới bao nhiêu ký tự thì coi là CHƯA có chữ, phải OCR')
    a = a.parse_args()

    d = GOC / a.ro
    tep = [f for f in sorted(os.listdir(d)) if du_an_cua(f)]
    print(f'{a.ro}: {len(tep)} tệp thuộc 090/095')

    ra, can_ocr, hong = [], [], []
    for f in tep:
        p = d / f
        duoi = p.suffix.lower()
        fn = DOC.get(duoi)
        if fn is None:
            hong.append((f, f'không đọc được đuôi {duoi}')); continue
        try:
            chu = fn(str(p))
        except Exception as e:
            hong.append((f, f'{type(e).__name__}: {e}'.replace('\n', ' ')[:90])); continue
        n = len(chu.strip())
        rec = {'tep': str(p), 'ten': f, 'ro': a.ro, 'duoi': duoi,
               'du_an': du_an_cua(f), 'so_ky_tu': n, 'chu': chu}
        if n < a.nguong:
            can_ocr.append(f); rec['can_ocr'] = True
        ra.append(rec)

    (TM / a.ra).write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in ra))
    print(f'  có chữ nhúng   : {len(ra) - len(can_ocr)}')
    print(f'  CẦN OCR (ít chữ): {len(can_ocr)}')
    print(f'  không mở được  : {len(hong)}')
    for f, e in hong[:6]: print(f'      {f[:52]} → {e}')
    print(f'  → {TM / a.ra}')

main()
