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
import json, re, collections, unicodedata
from pathlib import Path

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

# Tiêu đề biểu mẫu. Nới lỏng khoảng trắng và vài chữ OCR hay đọc sai.
#
# 29/08/2026 — SỬA HAI KHUYẾT TẬT ĐO ĐƯỢC TRÊN 143 TRANG MẪU:
#
# (1) MỘT TỆP LÀ MỘT BỘ HỒ SƠ, KHÔNG PHẢI MỘT CHỨNG TỪ.
#     Mở tay 24 tệp: tệp "1405-2026HĐKTNH-IBS…GHL3.pdf" có 8 trang gồm đề nghị thanh
#     toán (tr1) · hoá đơn (tr3) · phiếu nhập kho (tr4,5) · biên bản giao nhận (tr6) ·
#     HỢP ĐỒNG (tr7). Trong 143 trang mẫu chỉ 10 trang thật sự là hợp đồng, và 4 tệp
#     mang tên hợp đồng KHÔNG có trang hợp đồng nào. Xếp cả tệp vào một loại là sai gốc:
#     bộ bóc sau đó trộn số của nhiều chứng từ khác nhau vào một dòng.
#     → Phân loại THEO TỪNG TRANG. Khoá 'loai' cũ giữ nguyên nghĩa (mọi loại có trong
#       tệp) để boc_thanh_toan / boc_hop_dong_2025 không hỏng; thêm 'trang' và 'loai_chinh'.
#
# (2) THỨ TỰ = ĐỘ CHẮC CHẮN, và chỉ soi ĐẦU TRANG.
#     Bản cũ soi 2 TRANG ĐẦY nên bắt cả chữ "Hợp đồng kinh tế số 1405-2026" nằm trong ô
#     diễn giải của giấy đề nghị thanh toán → gán nhầm trang 1 thành Hợp đồng. 39/135 tệp
#     khớp nhiều loại cùng lúc vì lý do này. Tiêu đề nằm ở ĐẦU trang; soi 600 ký tự đầu
#     là đủ. "Hợp đồng" xuống CUỐI danh sách vì nó bị nhắc lại ở khắp mọi chứng từ khác.
#
# Năm loại dưới đây thiếu hẳn ở bản cũ, đều gặp thật khi mở tay: phiếu nhập kho (14/143
# trang mẫu), đơn đặt hàng, báo giá, đề nghị mở LC, và công văn đề nghị thanh toán do
# NHÀ CUNG CẤP gửi (khác biểu mẫu BM QT19-TC-01 của IBS). Thiếu chúng là lý do chính
# khiến 32/135 tệp bị xếp 'CHƯA NHẬN RA'.
# 29/08/2026 (2) — MỌI MẪU VIẾT KHÔNG DẤU, và so trên văn bản ĐÃ BỎ DẤU.
# Lý do đo được: Vision đọc "GIẤY ĐỀ NGHỊ MỞ LC" thành "GIẤY ĐẺ NGHỊ MỞ LC" (dấu huyền
# hoá dấu hỏi). Mẫu cũ viết [EỀ] nên trượt Ẻ, trang bị rơi xuống mẫu "Hợp đồng" phía dưới
# vì trong ô diễn giải có chữ "SALES CONTRACT". Viết mẫu có dấu là tự chuốc cả một LỚP lỗi:
# mỗi nguyên âm tiếng Việt có 6 dấu, OCR đọc lệch dấu là chuyện thường. Bỏ dấu hai đầu
# thì một mẫu chịu được cả sáu.
MAU = [
    # ── tiêu đề riêng biệt, gần như không nhầm được ──
    ('Đề nghị thanh toán',        r'GIAY\s+DE\s+NGHI\s+THANH\s+TOAN|PAYMENT\s+REQUEST'),
    ('Đề nghị mở LC',             r'DE\s+NGHI\s+MO\s+L\s*/?\s*C\b|GIAY\s+DE\s+NGHI\s+MO\b'),
    ('Đề nghị tạm ứng',           r'DE\s+NGHI\s+TAM\s*[-–]?\s*UNG|GIAY\s+DE\s+NGHI\s+TAM'),
    ('Hoá đơn GTGT',              r'HOA\s*[-–]?\s*DON\s+GIA\s+TRI\s+GIA\s+TANG|VAT\s+INVOICE|COMMERCIAL\s+INVOICE'),
    ('Phiếu nhập kho',            r'PHIEU\s+NHAP\s+KHO|GOODS\s+RECEI(VED|PT)\s+NOTE|\bGRN\b'),
    ('Biên bản giao hàng',        r'BIEN\s+BAN\s+(GIAO\s+NHAN|BAN\s+GIAO|GIAO\s+HANG)|DELIVERY\s+(NOTE|RECORD)|PHIEU\s+GIAO\s+HANG'),
    ('Biên bản nghiệm thu vật tư',r'MATERIAL\s+INSPECTION\s+REPORT|MATERIAL\s+RECEIV|BIEN\s+BAN\s+NGHIEM\s+THU'),
    ('PR · Đề nghị mua vật tư',   r'PURCHASE\s+REQUISITION|DE\s+NGHI\s+MUA\s+VAT\s+T'),
    ('MSDT · Giải trình mua sắm', r'BID\s+ANALYS|GIAI\s+TRINH\s+MUA\s+SAM|GIAI\s+TRINH\s+MSDT'),
    ('Đơn đặt hàng · PO',         r'DON\s+DAT\s+HANG|PURCHASE\s+ORDER'),
    ('Báo giá',                   r'\bBAO\s+GIA\b|QUOTATION|BANG\s+BAO\s+GIA'),
    ('Bảng kê khối lượng',        r'BANG\s+(TONG\s+HOP\s+)?KHOI\s+LUONG|BANG\s+KE\s+KHOI'),
    ('Quyết toán',                r'QUYET\s+TOAN'),
    ('Công văn đề nghị thanh toán', r'KINH\s+GUI[\s\S]{0,400}?DE\s+NGHI[\s\S]{0,40}?THANH\s+TOAN|V/V[\s:]{0,4}DE\s+NGHI\s+THANH\s+TOAN'),
    # ── "Hợp đồng" ĐỂ CUỐI: chữ này bị nhắc lại trong hầu hết chứng từ khác ──
    ('Hợp đồng',                  r'HOP\s*[-–]?\s*DONG\s+(KINH\s+TE|MUA\s+BAN|NGUYEN\s+TAC)|SALES?\s+CONTRACT\b|DIEU\s+1\s*:?\s*HANG\s+HOA'),
]

# Chỉ soi phần ĐẦU mỗi trang — tiêu đề biểu mẫu nằm ở đó.
# 1200 là con số ĐO ĐƯỢC, không phải chọn bừa. Quét 600/900/1200/1600/2400 trên 16 chứng
# từ có đáp án gõ tay × 4 máy OCR: 1200 cho 51 đúng / 3 sai (Vision đạt 16/16). Hẹp hơn
# thì trượt PR NẰM NGANG — Vision đọc theo thứ tự thị giác nên tiêu đề rơi xuống ký tự
# thứ 786 và 972. Rộng hơn 1200 thì thân bài gây nhiễu, tụt còn 48 đúng / 6 sai.
DAU_TRANG = 1200

def _bo_dau(s):
    """Bỏ dấu tiếng Việt. Đ/đ KHÔNG tự tách dưới NFD nên phải thay tay trước."""
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn')

def loai_mot_trang(chu):
    """Trả về loại của MỘT trang, hoặc None. Thứ tự MAU = thứ tự ưu tiên."""
    dau = _bo_dau((chu or '')[:DAU_TRANG]).upper()
    return next((ten for ten, rx in MAU if re.search(rx, dau)), None)

def main():
    du = {r['tep']: r for r in json.loads((TM / 'du_an_theo_noi_dung.json').read_text())}
    ra = []
    for f in ('tt_hd_tesseract.ndjson', 'tt_hd_chu_nhung.ndjson'):
        for l in (TM / f).open():
            d = json.loads(l)
            # Phân loại TỪNG TRANG — một tệp là một bộ hồ sơ, không phải một chứng từ.
            trang = [{'so': t.get('so', i + 1), 'loai': loai_mot_trang(t.get('chu', ''))}
                     for i, t in enumerate(d.get('trang', []))]
            co = [x['loai'] for x in trang if x['loai']]
            # 'loai' giữ nguyên nghĩa cũ (mọi loại có trong tệp) cho script đang dùng.
            loai = sorted(set(co), key=lambda x: [t for t, _ in MAU].index(x))
            # loại CHÍNH = loại hiếm nhất trong bộ, hoặc loại của trang 1 nếu chỉ có một.
            loai_chinh = None
            if co:
                dem = collections.Counter(co)
                loai_chinh = min(loai, key=lambda x: (dem[x], [t for t, _ in MAU].index(x)))
            r = du.get(d['tep'], {})
            ra.append({'tep': d['tep'], 'ten': d['ten'], 'khu': r.get('khu'),
                       'du_an': r.get('ket'), 'bac': r.get('bac'),
                       'loai': loai or ['CHƯA NHẬN RA'],
                       'loai_chinh': loai_chinh or 'CHƯA NHẬN RA',
                       'so_trang': len(trang),
                       'so_trang_nhan_ra': sum(1 for x in trang if x['loai']),
                       'trang': trang})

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
