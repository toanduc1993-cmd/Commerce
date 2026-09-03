#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""BƯỚC 1 — lấy NGÀY BÁO GIÁ cho 103 gói thầu.

VÌ SAO CẦN
Yêu cầu "so sánh nhà cung cấp trong cùng một đoạn thời gian" không làm được:
    BidAnalysis.bidDate      0/103 gói có giá trị
    BidAnalysis.bidCodeYymm  103/103 đều là '2608' — giá trị chèn sẵn, không phải ngày
    BidQuoteVendor           không có cột ngày báo giá
Ngày THẬT nằm trong bảng theo dõi Excel nguồn: mỗi sheet nhà cung cấp có một dòng
"DATE: MAY.27TH,2024" hoặc "Ngày 15-4-2026" ở đầu sheet.
Đo trước: 99/140 sheet của dự án 095 và 11/33 sheet của 090 có ngày kèm NĂM.

CÁCH NỐI
BidAnalysis.sourceSheetName RỖNG (0/103) nên không nối thẳng được. Nhưng legacyBidCode
và subject chính là TÊN SHEET ("Bat trần toàn 14-4", "Màng bọc thanh báu 15-4").
Nối bằng tên đã chuẩn hoá, ghi rõ nối được bằng bậc nào.

KHÔNG BỊA NĂM. Ngày chỉ có ngày-tháng mà không có năm thì để trống và gắn cờ.
"""
import openpyxl, psycopg2, re, json, unicodedata, os, sys
from pathlib import Path

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = Path(__file__).resolve().parents[1] / '.env'
    for d in open(env, encoding='utf-8'):
        if d.strip().startswith('DATABASE_URL='):
            return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

V = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN')
B = V / 'IBSHI/mua-hang/00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật 07-08-2026'
RA = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

THANG = {'JAN':1,'FEB':2,'MAR':3,'APR':4,'MAY':5,'JUN':6,
         'JUL':7,'AUG':8,'SEP':9,'OCT':10,'NOV':11,'DEC':12}
RE_ANH = re.compile(r'(?i)\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z.]*\s*\.?\s*'
                    r'(\d{1,2})(?:TH|ST|ND|RD)?\s*[,.]?\s*(20\d{2})')
RE_VIET = re.compile(r'(?i)ng[aà]y\s*:?\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(20\d{2})')
RE_SO   = re.compile(r'(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})(?!\d)')

def doc_ngay(s):
    """Trả (yyyy-mm-dd, kiểu) hoặc None. KHÔNG đoán năm."""
    m = RE_ANH.search(s)
    if m:
        th = THANG[m.group(1)[:3].upper()]
        return f'{m.group(3)}-{th:02d}-{int(m.group(2)):02d}', 'ANH'
    for rx, ten in ((RE_VIET, 'VIET'), (RE_SO, 'SO')):
        m = rx.search(s)
        if m:
            d, th, n = int(m.group(1)), int(m.group(2)), m.group(3)
            if 1 <= d <= 31 and 1 <= th <= 12:
                return f'{n}-{th:02d}-{d:02d}', ten
    return None

def kd(s):
    s = (s or '').replace('Đ','D').replace('đ','d')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]', '', s.lower())

def quet_sheet():
    """Đọc mọi sheet của hai bảng theo dõi, lấy ngày ở 15 dòng đầu."""
    ra = {}
    for ma in ('095', '090'):
        f = B / f'2026 08 07 Theo dõi dự án {ma}_Rev D1.xlsx'
        if not f.exists(): print(f'  ✗ không có {f.name}'); continue
        wb = openpyxl.load_workbook(f, read_only=True, data_only=True)
        for ten in wb.sheetnames:
            ws = wb[ten]; ng = None
            # 15 dòng đầu bắt được 109/168 sheet. Quét sâu 60 dòng để vét nốt — nhiều
            # sheet có khối tiêu đề dài hoặc ngày nằm ở chân bảng báo giá.
            for i, row in enumerate(ws.iter_rows(values_only=True)):
                if i > 59: break
                s = ' '.join(str(x) for x in row if x is not None)
                ng = doc_ngay(s)
                if ng: break
            ra[kd(ten)] = {'sheet': ten, 'du_an': ma,
                           'ngay': ng[0] if ng else None, 'kieu': ng[1] if ng else None}
        wb.close()
    return ra

def main():
    print('═══ BƯỚC 1 · LẤY NGÀY BÁO GIÁ ═══\n')
    sh = quet_sheet()
    co = sum(1 for v in sh.values() if v['ngay'])
    print(f'  quét {len(sh)} sheet · {co} sheet có ngày ({100*co//max(len(sh),1)}%)\n')

    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); c = cn.cursor()
    c.execute('SELECT id,"bidCode",COALESCE("legacyBidCode",\'\'),COALESCE(subject,\'\') FROM "BidAnalysis"')
    goi = c.fetchall()

    ra = []; dem = {'KHỚP TÊN SHEET': 0, 'KHỚP MỘT PHẦN': 0, 'KHÔNG NỐI ĐƯỢC': 0,
                    'NỐI ĐƯỢC NHƯNG SHEET KHÔNG CÓ NGÀY': 0}
    for gid, bc, lg, sj in goi:
        k1, k2 = kd(lg), kd(sj)
        v = sh.get(k1) or sh.get(k2); bac = 'KHỚP TÊN SHEET'
        if not v:                       # nới: tên sheet chứa tên gói hoặc ngược lại
            for kk, vv in sh.items():
                if k1 and (k1 in kk or kk in k1) and len(k1) >= 6:
                    v, bac = vv, 'KHỚP MỘT PHẦN'; break
        if not v:
            ra.append({'id': gid, 'bidCode': bc, 'ten_goi': lg, 'ngay': None,
                       'bac': 'KHÔNG NỐI ĐƯỢC', 'sheet': None, 'kieu': None}); continue

        ng, kieu2, bac2 = v['ngay'], v['kieu'], bac if v['ngay'] else 'SHEET KHÔNG CÓ NGÀY'
        if not ng:
            # BẬC DỰ PHÒNG — ngày nằm trong TÊN GÓI. Chỉ nhận ngày CÓ ĐỦ NĂM.
            # Ngày kiểu "20-3" thiếu năm thì BỎ, không suy năm từ dự án: mọi ngày
            # tra được đều là 2026 nhưng đó là quan sát, không phải luật.
            g = doc_ngay(lg) or doc_ngay(sj)
            if g: ng, kieu2, bac2 = g[0], g[1], 'NGÀY TRONG TÊN GÓI'
        ra.append({'id': gid, 'bidCode': bc, 'ten_goi': lg, 'ngay': ng,
                   'bac': bac2, 'sheet': v['sheet'], 'kieu': kieu2})

    (RA / 'ngay_bao_gia.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1), encoding='utf-8')
    import collections
    print('  ── KẾT QUẢ NỐI 103 GÓI ──')
    for k, vv in collections.Counter(x['bac'] for x in ra).most_common():
        print(f'    {vv:>4}  {k}')
    n = sum(1 for x in ra if x['ngay'])
    print(f'\n  → {n}/103 gói CÓ NGÀY = {100*n//103}%')
    if n:
        ds = sorted(x['ngay'] for x in ra if x['ngay'])
        print(f'    sớm nhất {ds[0]} · muộn nhất {ds[-1]}')
        import collections
        nam = collections.Counter(x['ngay'][:4] for x in ra if x['ngay'])
        print('    theo năm: ' + ' · '.join(f'{k}: {v}' for k, v in sorted(nam.items())))
    print(f'\n✓ ghi {RA}/ngay_bao_gia.json')

if __name__ == '__main__': main()
