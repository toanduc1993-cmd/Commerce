#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
phan_vat_lieu_prdetail_20260825.py — TRỤC THỨ BA ĐỂ TÁCH RFQ: VẬT LIỆU

Anh Hưng: "tách danh sách, tạo yêu cầu báo giá (RFQ) từ đây, theo nhóm vật tư đã
được phân loại ở PR đầu vào (vật tư chính, thép tấm, thép hình, thép cacbon, inox…)"

Nhóm anh mô tả thật ra là BA TRỤC chồng lên nhau, không phải một:
    1. MỤC PR      VTC01-04 · VPK · VDK · A/B/C   — đọc từ mã dòng PR
    2. HỌ VẬT TƯ   thép tấm/hình/ống/tròn · bu lông · vật tư hàn · sơn
                                                   — cột "materialFamily"
    3. VẬT LIỆU    THÉP cacbon · INOX · MẠ KẼM    — TỆP NÀY
"thép cacbon" và "inox" là trục 3; "thép tấm/thép hình" là trục 2; "vật tư chính"
là trục 1. Thiếu trục nào cũng không tách đúng được: thép tấm SS400 và thép tấm
SUS304 cùng cỡ là hai đơn hỏi giá khác nhau, gửi khác nhà cung cấp.

Vì sao KHÔNG dùng "materialGroupCode": chú thích canHoiGiaController đã ghi rõ cột
đó từng bị script cũ đóng dấu "thép carbon" lên tấm lấy sáng composite. Hiện nó
NULL 995/995. Không hồi sinh cột bẩn — thêm cột mới, sạch, có nguồn gốc rõ.

NGUỒN SUY: lib_van_tay — cùng bộ vân tay dùng cho cấp mã, nên hai nơi không bao
giờ lệch định nghĩa. Nó đọc SUS/A312-TP304/JIS.G4304 ra INOX, Galv/HDG ra MẠ KẼM.

Chạy: python3 backend/scripts/phan_vat_lieu_prdetail_20260825.py [--ghi]
"""
import collections
import io
import os
import sys

import psycopg2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib_van_tay as L

GHI = '--ghi' in sys.argv
GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NHAN = {'THEP': 'THEP', 'INOX': 'INOX', 'MAKEM': 'MAKEM'}


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(os.path.join(GOC, '.env'), encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def main():
    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute("""SELECT id, "itemName", profile, grade FROM "PrDetail" """)
    ds = cur.fetchall()

    hang, dem = [], collections.Counter()
    for _id, ten, prof, grade in ds:
        try:
            v = L.van_tay(f'{ten or ""} {grade or ""}', prof)
        except Exception:                                          # noqa: BLE001
            v = None
        vl = NHAN.get(v[4]) if v and v[0] else None
        dem[vl or '(chưa suy được)'] += 1
        if vl:
            hang.append((vl, _id))

    print(f'Dòng PR: {len(ds):,}')
    for k, v in dem.most_common():
        print(f'   {k:18} {v:5,}')

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cur.execute("""ALTER TABLE "PrDetail" ADD COLUMN IF NOT EXISTS "materialKind" text""")
    cur.execute("""COMMENT ON COLUMN "PrDetail"."materialKind" IS
        'THEP | INOX | MAKEM — suy từ lib_van_tay 25/08/2026, trục thứ ba để tách RFQ. '
        'KHÔNG phải materialGroupCode (cột đó bẩn, xem canHoiGiaController)'""")
    cur.executemany('UPDATE "PrDetail" SET "materialKind"=%s WHERE id=%s', hang)
    cur.execute("""SELECT count("materialKind") FROM "PrDetail" """)
    n = cur.fetchone()[0]
    if n != len(hang):
        cn.rollback()
        sys.exit(f'HUỶ — ghi {n}, lẽ ra {len(hang)}')
    cn.commit()
    print(f'\n   ✓ ghi {n:,}/{len(ds):,} dòng có vật liệu')


if __name__ == '__main__':
    main()
