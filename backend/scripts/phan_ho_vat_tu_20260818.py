# -*- coding: utf-8 -*-
"""Phân HỌ vật tư cho "PrDetail" — nền của cột "NHÀ CUNG CẤP ĐỀ XUẤT" ở module 2.

VÌ SAO KHÔNG DÙNG "materialGroupCode": cột đó trống 4.655/6.052 dòng, và 1.397 dòng có
thì do script cũ tra CHỮ CÁI ĐẦU của mã dòng sinh ra (A→VTC, B→VPK) — cách đó đã đóng dấu
"thép carbon" lên tấm lấy sáng composite ở gói 009. Không xây tiếp trên nền bẩn.

VÌ SAO PHÂN LOẠI BẰNG PYTHON CHỨ KHÔNG BẰNG SQL: cơ sở dữ liệu để server_encoding = SQL_ASCII,
nên regex có lớp ký tự tiếng Việt bị hiểu theo BYTE và âm thầm trả sai:
    'Thép tấm' ~* 'th[eé]p t[aấ]m'  ->  false
    'Thép tấm' LIKE '%Thép tấm%'    ->  true
Phân loại chữ tiếng Việt trong SQL ở CSDL này là cái bẫy không báo lỗi.

HỌ chỉ để GỢI Ý nhà cung cấp. Không dùng để nối nhu cầu ↔ báo giá (xem PrQuoteLink).
Chạy: python3 phan_ho_vat_tu_20260818.py [--ghi]
"""
import sys, re, unicodedata, collections, psycopg2

GHI = '--ghi' in sys.argv
DSN = 'postgresql://vpi_user:VpiProcurement2026!@127.0.0.1:54321/vpi_procurement'

def kd(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return s.replace('đ', 'd').replace('Đ', 'D').lower()

# Họ nào ánh xạ được sang nhóm NCC thì mới giữ. Tỷ lệ đo trên 432 tỷ đ lịch sử nhập kho:
#   thep_tam 99,6% THEP · thep_hinh 98,9% THEP · thep_ong 97,2% THEP · thep_tron 91,3% THEP
#   son 92,9% SON · vat_tu_han 48,1% VTH + 38,7% VLH · bulong 46,7% BLG + 40,1% THEP
# ĐÃ LOẠI: 'dien' (chỉ 0,7 tỷ, nhóm DIEN chỉ chiếm 5,6% — phân loại sai) và 'bao_on'
# (96,3% rơi vào THEP, tức là NCC thép bán kèm chứ không phải NCC bảo ôn).
HO = [
    ('thep_tam',   r'thep tam|^ton |ton tam|ton lop|thep la|ton nham'),
    # 25/08/2026 — thêm thép hộp: RHS/SHS là thép hình rỗng, cùng nhà cung cấp
    # với thép hình đặc. Đo: 9 dòng "THÉP HỘP VUÔNG"/"Thép hộp" đang rơi ra ngoài.
    ('thep_hinh',  r'thep hinh|thep h\d|thep i\d|thep u\d|thep v\d|thep l\d|thep c\d|xa go|h beam|thep goc'
                   r'|thep hop|hop vuong|(?<![a-z])rhs\d|(?<![a-z])shs\d'),
    ('thep_ong',   r'thep ong|steel pipe|ong thep|chs'),
    ('thep_tron',  r'thep tron|thep thanh|thep cay|thep dac|thep xoan'),
    # 25/08/2026 — bốn chỗ sót đo được: "Đệm" 66 dòng · "Ốc" 41 · "WASHER" 9 ·
    # "NUT-MẠ KẼM NÓNG" 4 (mẫu cũ '^nut ' đòi dấu cách nên hụt dạng có gạch nối).
    # Neo ^ và \b cho 'oc' và 'dem' vì hai từ này quá ngắn, thả lỏng là bắt bừa.
    ('bulong',     r'bu long|bulong|oc vit|long den|dai oc|^vit |bolt|^nut\b|nut-'
                   r'|^dem\b|vong dem|washer|^oc\b|thanh ren|u bolt'),
    # đinh hàn (weld stud) là vật tư hàn — bắn bằng súng hàn, mua cùng NCC que hàn.
    ('vat_tu_han', r'que han|day han|da cat|da mai|mui khoan|welding|dinh han|weld stud'),
    ('son',        r'son |thinner|dung moi|paint'),
]

def ho(*truong):
    k = kd(' '.join(str(t or '') for t in truong))
    for n, p in HO:
        if re.search(p, k):
            return n
    return None

print('⚠  GHI THẬT\n' if GHI else '○  CHẠY THỬ — không ghi gì. Thêm --ghi để ghi thật.\n')

cn = psycopg2.connect(DSN); cn.set_client_encoding('UTF8'); cur = cn.cursor()
cur.execute('SELECT id, "itemName", profile FROM "PrDetail"')
rows = cur.fetchall()
gan, dem = [], collections.Counter()
for pid, ten, prof in rows:
    h = ho(ten, prof)
    dem[h or '(khong xac dinh)'] += 1
    if h: gan.append((h, pid))

print(f'  {len(rows)} dòng nhu cầu → phân được {len(gan)} ({100*len(gan)//len(rows)}%)')
for k, v in dem.most_common():
    print(f'     {k:22s} {v:5d}')

if GHI:
    cur.execute('DROP TABLE IF EXISTS "_backup_PrDetail_family_20260818"')
    cur.execute('CREATE TABLE "_backup_PrDetail_family_20260818" AS SELECT id, "materialFamily" FROM "PrDetail"')
    cur.executemany('UPDATE "PrDetail" SET "materialFamily"=%s WHERE id=%s', gan)
    cn.commit()
    cur.execute('SELECT count("materialFamily"), count(*) FROM "PrDetail"')
    a, b = cur.fetchone()
    print(f'\n  Đã ghi: {a}/{b} dòng có họ vật tư')
cn.close()
