#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
dung_bang_ncc_theo_ho_20260825.py — XẾP HẠNG NCC THEO ĐÚNG HỌ VẬT TƯ HỌ TỪNG BÁN

Anh Hưng: "Phần đề xuất nhà cung cấp của anh đâu rồi."

Sau khi nạp "AccountingInbound" (15.112 dòng / 433,6 tỷ), gợi ý NCC đã hiện —
NHƯNG SAI CHẤT LƯỢNG: bu lông, thép tấm, thép tròn đều gợi ý y hệt nhau
(cùng một bộ ba NCC). Vì canHoiGiaController xếp hạng theo TỔNG chi
tiêu của cả NHÓM NCC ("groupCode" = THEP), không phải theo họ vật tư. Chính chú
thích của nó ghi phải xếp "theo lịch sử THẬT của chính họ vật tư đó" — phần đó
chưa được cài.

Đo thử xếp theo đúng họ, khác hẳn và dùng được ngay:
    mỗi họ ra một bộ NCC khác hẳn, khớp đúng ngành hàng — thép tấm, thép ống, bu lông
    và sơn không còn dùng chung một danh sách nữa. Riêng bu lông đổi sang NCC chuyên
    bu lông thay vì NCC vật tư tiêu hao.
    (Số liệu chi tiêu cụ thể cố ý KHÔNG ghi ở đây — kho mã này CÔNG KHAI trên GitHub.
     Chạy lại script rồi truy vấn ncc_theo_ho_vat_tu nếu cần con số.)

VÌ SAO PHÂN LOẠI Ở PYTHON CHỨ KHÔNG PHẢI SQL: y như phan_ho_vat_tu đã ghi —
CSDL để server_encoding = SQL_ASCII nên regex có lớp ký tự tiếng Việt bị hiểu
theo BYTE và âm thầm trả sai. Dùng chung đúng bảng HO của phan_ho_vat_tu để hai
đầu (nhu cầu ↔ lịch sử) không bao giờ lệch định nghĩa.

Bảng dựng ra CHỈ để GỢI Ý. Không ràng buộc gì, dựng lại được bất cứ lúc nào.

Chạy: python3 backend/scripts/dung_bang_ncc_theo_ho_20260825.py [--ghi]
"""
import collections
import io
import os
import re
import sys

import psycopg2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# BẪY: phan_ho_vat_tu_20260818 KHÔNG có chốt `if __name__ == '__main__'`, nên
# import là nó chạy toàn bộ — và nếu sys.argv còn '--ghi' thì nó GHI vào CSDL
# lần nữa. Cất argv đi trước khi import rồi trả lại, để chỉ mượn bảng HO và hàm kd.
_argv = sys.argv[:]
sys.argv = [sys.argv[0]]
import phan_ho_vat_tu_20260818 as PH          # dùng CHUNG bảng HO, không chép lại
sys.argv = _argv

GHI = '--ghi' in sys.argv
GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TU_NGAY = '2024-01-01'          # cùng mốc mà canHoiGiaController đang dùng


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(os.path.join(GOC, '.env'), encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def ho_cua(ten):
    t = PH.kd(ten or '')
    return next((h for h, p in PH.HO if re.search(p, t)), None)


def main():
    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute("""SELECT a."vendorId", a."matNameRaw", a.amount, a."docDate"
                     FROM "AccountingInbound" a
                    WHERE a."vendorId" IS NOT NULL AND a.amount > 0
                      AND a."docDate" >= %s""", (TU_NGAY,))
    ds = cur.fetchall()
    print(f'Giao dịch từ {TU_NGAY}: {len(ds):,}')

    gom = collections.defaultdict(lambda: [0, 0.0, None])
    bo = 0
    for vid, ten, tien, d in ds:
        h = ho_cua(ten)
        if not h:
            bo += 1
            continue
        r = gom[(vid, h)]
        r[0] += 1
        r[1] += float(tien)
        r[2] = d if r[2] is None or d > r[2] else r[2]
    print(f'   phân được họ : {len(ds)-bo:,} · không phân được: {bo:,}')

    theo_ho = collections.Counter(h for _v, h in gom)
    print('   cặp (NCC × họ): ' + ' · '.join(f'{k} {v}' for k, v in theo_ho.most_common()))

    hang = [(v, h, n, t, d) for (v, h), (n, t, d) in gom.items()]
    print(f'\n   sẽ ghi {len(hang):,} dòng')

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cur.execute("""
      CREATE TABLE IF NOT EXISTS ncc_theo_ho_vat_tu (
        vendor_id  text  NOT NULL,
        ho         text  NOT NULL,
        so_lan     int   NOT NULL,
        tong_tien  numeric NOT NULL,
        lan_cuoi   timestamp,
        dung_luc   timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (vendor_id, ho))""")
    cur.execute('TRUNCATE ncc_theo_ho_vat_tu')
    cur.executemany("""INSERT INTO ncc_theo_ho_vat_tu
        (vendor_id, ho, so_lan, tong_tien, lan_cuoi) VALUES (%s,%s,%s,%s,%s)""", hang)
    cur.execute('CREATE INDEX IF NOT EXISTS ncc_theo_ho_idx ON ncc_theo_ho_vat_tu (ho, tong_tien DESC)')

    cur.execute('SELECT count(*), count(DISTINCT ho), sum(tong_tien) FROM ncc_theo_ho_vat_tu')
    n, nh, t = cur.fetchone()
    if n != len(hang):
        cn.rollback()
        sys.exit(f'HUỶ — ghi {n}, lẽ ra {len(hang)}')
    cn.commit()
    print(f'\n   ✓ {n:,} dòng · {nh} họ · {float(t):,.0f} đ')
    cur.execute("""SELECT ho, count(*) FROM ncc_theo_ho_vat_tu GROUP BY 1 ORDER BY 2 DESC""")
    for h, c in cur.fetchall():
        print(f'      {h:14} {c:4} nhà cung cấp')


if __name__ == '__main__':
    main()
