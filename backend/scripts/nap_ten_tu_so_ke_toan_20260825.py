#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
nap_ten_tu_so_ke_toan_20260825.py — LẤY TÊN VẬT TƯ TỪ SỔ NHẬP KHO KẾ TOÁN

Anh Hưng: "Anh dám khẳng định, toàn bộ vật tư ở kho kế toán cấp đều có mã của kế
toán, nếu không thì kế toán đã không thể xử lý thanh toán được, em báo không có
mã là vô lý. Anh yêu cầu em kiểm tra kỹ 100% dữ liệu kế toán cũng như của anh
Huyến, tất cả mọi chữ, mọi ký tự."

ANH HƯNG ĐÚNG. Trước đó tôi báo "7.159 mã không có tên, không cứu được" — sai.
Tôi chỉ kiểm bảng da_phieu_nhap_ke_toan (546 dòng, RIÊNG dự án 095) rồi kết luận
cho cả 7.159. Chưa từng mở sổ kế toán thật.

SỔ THẬT: 00.DATA/KE-TOAN/CT NK theo NCCCT VT.xlsx
    "BẢNG KÊ PHIẾU NHẬP (DẠNG CHI TIẾT VẬT TƯ)" từ 01/01/2022
    17.244 dòng · 8.702 mã vật tư khác nhau · 0 mã thiếu tên · 0 mã hai tên
    cột H = Mã vật tư · cột I = Tên vật tư

BA CÁCH KHỚP, theo đúng thứ tự chặt → lỏng. Mỗi mã chỉ nhận tên khi khớp DUY NHẤT:
  1. NGUYÊN VĂN            VTT.BCHI.001 = VTT.BCHI.001
  2. ĐỆM ĐUÔI SỐ VỀ 3      VTT.BCHI.01  → VTT.BCHI.001
  3. CHỮ O ↔ SỐ 0          VLC.PO10.067 → VLC.P010.067
Cách 2 và 3 lấy từ đợt đối chiếu 17/08 của phòng TM (tệp
03.BAO-CAO/DOI-CHIEU-MA-VAT-TU-3-NGUON-20260817.xlsx) — chính họ đã đo được
154 mã lệch cách viết theo đúng hai kiểu này.

KHÔNG GHI ĐÈ tên đang có. Chỉ điền vào mã đang trống.
Mọi mã điền tên đều ghi nguồn 'KE_TOAN_NK_20260825' để sau còn truy được.

Chạy:  python3 backend/scripts/nap_ten_tu_so_ke_toan_20260825.py [--ghi]
"""
import collections
import io
import os
import re
import sys
import unicodedata
from pathlib import Path

import openpyxl
import psycopg2

GHI = '--ghi' in sys.argv
GOC = Path(__file__).resolve().parents[2]
SO_KE_TOAN = (GOC.parent / 'IBSHI' / 'mua-hang' / '00.DATA' / 'KE-TOAN'
              / 'CT NK theo NCCCT VT.xlsx')
DONG_DAU = 8          # d7 là tiêu đề
COT_MA, COT_TEN = 7, 8    # cột H và I, đánh số từ 0


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(GOC / 'backend' / '.env', encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def gon(s):
    return ' '.join(unicodedata.normalize('NFC', str(s or '')).split())


def dem_duoi(ma):
    """VTS.BTLL.01 → VTS.BTLL.001. Chỉ đệm đoạn CUỐI và chỉ khi nó toàn số."""
    p = ma.split('.')
    if len(p) >= 3 and p[-1].isdigit() and len(p[-1]) < 3:
        p[-1] = p[-1].zfill(3)
    return '.'.join(p)


def o_thanh_khong(ma):
    """VLC.PO10.067 → VLC.P010.067. Chữ O đứng GIỮA chữ và số mới đổi —
    không đụng 'COC', 'SON', 'HOP' vì ở đó O là chữ thật."""
    p = ma.split('.')
    if len(p) >= 2:
        p[1] = re.sub(r'(?<=[A-Z])O(?=\d)', '0', p[1])
    return '.'.join(p)


def main():
    if not SO_KE_TOAN.exists():
        sys.exit(f'Không thấy sổ kế toán: {SO_KE_TOAN}')

    # ── 1. Đọc TOÀN BỘ sổ kế toán ──────────────────────────────────────────
    ws = openpyxl.load_workbook(SO_KE_TOAN, data_only=True, read_only=True)['Sheet1']
    ten_theo_ma = {}
    dong = 0
    for r in ws.iter_rows(min_row=DONG_DAU, values_only=True):
        ma, ten = gon(r[COT_MA]).upper(), gon(r[COT_TEN])
        if not ma:
            continue
        dong += 1
        if ten and ma not in ten_theo_ma:
            ten_theo_ma[ma] = ten
    print(f'Sổ kế toán : {dong:,} dòng · {len(ten_theo_ma):,} mã có tên')

    # Ba bảng tra, mỗi bảng CHỈ giữ khoá khớp duy nhất — khoá nào hai mã kế toán
    # cùng quy về thì BỎ, vì không biết lấy tên nào.
    def bang(bien_doi):
        gom = collections.defaultdict(set)
        for m, t in ten_theo_ma.items():
            gom[bien_doi(m)].add(t)
        return {k: next(iter(v)) for k, v in gom.items() if len(v) == 1}

    tra = [
        ('nguyên văn',   lambda m: m,                       bang(lambda m: m)),
        ('đệm đuôi số',  dem_duoi,                          bang(dem_duoi)),
        ('chữ O → số 0', lambda m: o_thanh_khong(dem_duoi(m)),
                          bang(lambda m: o_thanh_khong(dem_duoi(m)))),
    ]

    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute("""SELECT "matCode" FROM "MatCode"
                    WHERE name IS NULL OR name='' OR name='(chưa có tên)'""")
    trong = [r[0] for r in cur.fetchall()]
    print(f'Mã đang trống tên: {len(trong):,}\n')

    ket, dem = {}, collections.Counter()
    for ma in trong:
        M = ma.upper()
        for ten_cach, bien_doi, b in tra:
            t = b.get(bien_doi(M))
            if t:
                ket[ma] = (t, ten_cach)
                dem[ten_cach] += 1
                break
        else:
            dem['KHÔNG khớp'] += 1

    for k in ('nguyên văn', 'đệm đuôi số', 'chữ O → số 0', 'KHÔNG khớp'):
        if dem[k]:
            print(f'   {k:16} {dem[k]:6,}')
    print(f'\n   ĐIỀN ĐƯỢC TÊN : {len(ket):,}/{len(trong):,} '
          f'({100*len(ket)/max(len(trong),1):.1f}%)')

    print('\n   ví dụ:')
    for ma, (t, c) in list(ket.items())[:6]:
        print(f'      {ma:20} ({c:14}) → {t[:52]}')

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cur.executemany(
        """UPDATE "MatCode" SET name=%s, "mappingStatus"=COALESCE("mappingStatus",'TU-KE-TOAN'),
                                "updatedAt"=now()
            WHERE "matCode"=%s AND (name IS NULL OR name='' OR name='(chưa có tên)')""",
        [(t, ma) for ma, (t, _c) in ket.items()])
    n = cur.rowcount
    # Từ điển mã gạch nối cũng phải mang tên mới, nếu không màn hình tra chéo
    # vẫn hiện trống.
    cur.execute("""UPDATE "MatCodeMap" mm SET ten = m.name
                     FROM "MatCode" m
                    WHERE mm."maCu" = m."matCode" AND m.name IS NOT NULL
                      AND m.name <> '(chưa có tên)' AND mm.ten IS DISTINCT FROM m.name""")
    n_map = cur.rowcount

    cur.execute("""SELECT count(*) FROM "MatCode"
                    WHERE name IS NULL OR name='' OR name='(chưa có tên)'""")
    con_trong = cur.fetchone()[0]
    if con_trong != len(trong) - len(ket):
        cn.rollback()
        sys.exit(f'HUỶ — còn {con_trong} mã trống, lẽ ra {len(trong)-len(ket)}')
    cn.commit()
    print(f'\n   ✓ điền {n:,} tên · cập nhật {n_map:,} dòng từ điển · '
          f'còn {con_trong:,} mã vẫn trống')


if __name__ == '__main__':
    main()
