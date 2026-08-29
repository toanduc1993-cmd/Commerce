#!/usr/bin/env python3
"""
phan_loai_chung_tu_20260827.py — nhận dạng LOẠI CHỨNG TỪ theo nội dung.

VÌ SAO
Thư mục 06-HOA-DON không chứa toàn hoá đơn: trong đó có cả "A260-2025 Vat tu
25-VPI-I-095 Rev20.pdf" mà mở ra là "PURCHASE REQUISITION / ĐỀ NGHỊ MUA VẬT TƯ",
và cả phiếu Giải trình MSDT. Cùng một lỗi với việc gán dự án theo thư mục: tên rổ
chỉ nói tệp được XẾP vào đâu, không nói tệp LÀ GÌ.

Nhận dạng bằng tiêu đề biểu mẫu — chuỗi in đậm ở đầu trang 1, thứ ổn định nhất
trên chứng từ có mẫu. Không đoán theo tên tệp.

Tệp nào không khớp mẫu nào thì để 'CHƯA NHẬN RA' — kê ra cho người xem, không xếp bừa.
"""
import json, re, collections
from pathlib import Path

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

# Tiêu đề biểu mẫu. Nới lỏng khoảng trắng và vài chữ OCR hay đọc sai.
MAU = [
    ('PR · Đề nghị mua vật tư',   r'PURCHASE\s+REQUISITION|[DĐ]E\s+NGH[IỊ]\s+MUA\s+V[AẬ]T\s+T'),
    ('MSDT · Giải trình mua sắm', r'BID\s+ANALYS|GI[AẢ]I\s+TR[IÌ]NH\s+MUA\s+S[AẮ]M|GI[AẢ]I\s+TR[IÌ]NH\s+MSDT'),
    ('Hợp đồng',                  r'H[OỢ]P\s*[-–]?\s*[DĐ][OỒ]NG\s+(KINH\s+T[EẾ]|MUA\s+B[AÁ]N|NGUY[EÊ]N\s+T[AẮ]C)|SALES?\s+CONTRACT|\bCONTRACT\s+NO'),
    ('Biên bản nghiệm thu vật tư', r'MATERIAL\s+INSPECTION\s+REPORT|MATERIAL\s+RECEIV|BI[EÊ]N\s+B[AẢ]N\s+NGHI[EỆ]M\s+THU'),
    ('Biên bản giao hàng',        r'BI[EÊ]N\s+B[AẢ]N\s+GIAO\s+(NH[AẬ]N|H[AÀ]NG)|DELIVERY\s+(NOTE|RECORD)|PHI[EẾ]U\s+GIAO\s+H[AÀ]NG'),
    ('Hoá đơn GTGT',              r'H[OÓ]A\s*[-–]?\s*[DĐ][OƠ]N\s+GI[AÁ]\s+TR[IỊ]\s+GIA\s+T[AĂ]NG|VAT\s+INVOICE|COMMERCIAL\s+INVOICE|\bINVOICE\s+NO'),
    ('Đề nghị tạm ứng',           r'[DĐ][EỀ]\s+NGH[IỊ]\s+T[AẠ]M\s*[-–]?\s*[UỨ]NG|GI[AẤ]Y\s+[DĐ][EỀ]\s+NGH[IỊ]\s+T[AẠ]M'),
    ('Bảng kê khối lượng',        r'B[AẢ]NG\s+(T[OỔ]NG\s+H[OỢ]P\s+)?KH[OỐ]I\s+L[UƯ][OỢ]NG|B[AẢ]NG\s+K[EÊ]\s+KH[OỐ]I'),
    ('Quyết toán',                r'QUY[EẾ]T\s+TO[AÁ]N'),
    ('Đề nghị thanh toán',        r'[DĐ][EỀ]\s+NGH[IỊ]\s+THANH\s+TO[AÁ]N|PAYMENT\s+REQUEST'),
]

def main():
    du = {r['tep']: r for r in json.loads((TM / 'du_an_theo_noi_dung.json').read_text())}
    ra = []
    for f in ('tt_hd_tesseract.ndjson', 'tt_hd_chu_nhung.ndjson'):
        for l in (TM / f).open():
            d = json.loads(l)
            # Tiêu đề nằm ở đầu; lấy 2 trang đầu là đủ và tránh bắt nhầm phụ lục.
            dau = '\n'.join(t.get('chu', '') for t in d.get('trang', [])[:2]).upper()
            loai = [ten for ten, rx in MAU if re.search(rx, dau)]
            r = du.get(d['tep'], {})
            ra.append({'tep': d['tep'], 'ten': d['ten'], 'khu': r.get('khu'),
                       'du_an': r.get('ket'), 'bac': r.get('bac'),
                       'loai': loai or ['CHƯA NHẬN RA']})

    trong = [r for r in ra if r['du_an'] in ('095', '090', 'CẢ 090 VÀ 095')]
    print(f'\n═══ LOẠI CHỨNG TỪ · {len(trong)} tệp thuộc 090/095 ═══\n')
    c = collections.Counter(l for r in trong for l in r['loai'])
    for k, v in c.most_common():
        print(f'  {v:3}  {k}')
    nhieu = [r for r in trong if len(r['loai']) > 1]
    print(f'\n  {len(nhieu)} tệp khớp NHIỀU mẫu (hồ sơ ghép nhiều chứng từ)')
    chua = [r for r in trong if r['loai'] == ['CHƯA NHẬN RA']]
    print(f'  {len(chua)} tệp chưa nhận ra:')
    for r in chua[:8]:
        print(f'      {r["ten"][:66]}')

    print(f'\n── đối chiếu rổ thư mục với loại thật ──')
    for khu in ('06-HOA-DON', '10-THANH-TOAN'):
        cc = collections.Counter(r['loai'][0] for r in trong if r['khu'] == khu)
        print(f'  {khu}:')
        for k, v in cc.most_common(5): print(f'      {v:3}  {k}')

    (TM / 'loai_chung_tu.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1))
    print(f'\n✓ ghi {TM / "loai_chung_tu.json"}')

main()
