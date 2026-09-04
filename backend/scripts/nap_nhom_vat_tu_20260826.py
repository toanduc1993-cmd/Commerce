#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
nap_nhom_vat_tu_20260826.py — ĐIỀN NHÓM VẬT TƯ CHO 995 DÒNG PR

Anh Hưng: "PR của dự án 090 — hàng số 12 là A Vật tư chính, hàng số 150 là B Vật tư
phụ. Đây là phân nhóm của 090. Em kiểm tra các file excel của 090."

ANH HƯNG ĐÚNG, VÀ TÔI ĐÃ ĐO SAI TRƯỚC ĐÓ. Tôi tra cột `itemCode` trong CSDL rồi kết
luận "090 có 0/437 dòng phân nhóm". Sai: mã dòng của 090 là I90-A1, I90-A123 — không
mang mã nhóm. Nhóm nằm ở HÀNG PHÂN ĐOẠN trong chính tệp Excel, cột A là chữ cái, cột
B là tên nhóm. Đây là lần thứ tư trong hai ngày tôi đo một thứ đại diện thay vì mở
nguồn gốc ra xem.

HAI DỰ ÁN, HAI CÁCH GHI NHÓM — CẢ HAI ĐỀU CÓ THẬT TRONG PR
  090  hàng phân đoạn trong Excel (I-090-ENG-001-REV43(PR).xlsx, sheet REV43)
         hàng  12  A.  Main-Material / Vật tư chính        137 dòng
         hàng 150  B.  Accessory-Material / Vật tư phụ     134 dòng
         hàng 285  C.  Packing-Material / Vật tư kiện      166 dòng
       Đối chiếu tệp ↔ CSDL: 437/437 mã KHỚP TUYỆT ĐỐI, không lệch mã nào.
  095  token GIỮA của mã dòng PR (I-095-ENG-001-REV 40.xlsx)
         I95-VTC01-001 → VTC01      VTC01 163 · VTC02 50 · VTC03 8
         I95-VPK-019   → VPK        VTC04 59 · VPK 216 · VDK 62     558 dòng

QUYẾT ĐỊNH CỦA ANH HƯNG 26/08/2026
  · Bộ nhóm gốc = HỆ MÃ CỦA 095 (VTC/VPK/VDK). Ánh xạ A→VTC, B→VPK, C→VDK.
  · Khai đủ BẢY nhóm, màn hình hiện hết cả 7 kể cả nhóm đang 0 dòng.

VTC01..04 là NHÓM CON của VTC, lưu ở materialSubGroupCode. Dự án 090 không chia nhóm
con nên cột đó để trống — trống là "PR không chia", KHÔNG phải "chưa biết".

CHỐT AN TOÀN: ghi trong MỘT giao dịch, kiểm ngay trong giao dịch, lệch một dòng là
huỷ toàn bộ. Số đối chiếu lấy từ chính tệp Excel, không lấy từ CSDL — để một lần đọc
sai không thể tự hợp thức hoá chính nó.

Chạy:  python3 backend/scripts/nap_nhom_vat_tu_20260826.py          # thử, không ghi
       python3 backend/scripts/nap_nhom_vat_tu_20260826.py --ghi    # ghi thật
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
VAULT = GOC.parent / 'IBSHI' / 'mua-hang' / '05. PR-CAC-DU-AN'
PR_090 = (VAULT / '90. 25-BRA-I090-13105 &13164 NE:6.PURCHASE REQUESITION (PR)'
          / '6.PURCHASE REQUESITION (PR) - I' / 'I-090-ENG-001-REV43(PR).xlsx')

# ── Bảy nhóm. Thứ tự này là thứ tự hiện trên màn hình. ────────────────────────
#    letter: chữ cái mà PR của 090 dùng. Nhóm nào 090 chưa dùng thì để None.
NHOM = [
    ('VTC', 'Vật tư chính',          'Main-Material',      'A',  1),
    ('VPK', 'Phụ kiện, bu lông',     'Accessory-Material', 'B',  2),
    ('VDK', 'Vật tư đóng kiện',      'Packing-Material',   'C',  3),
    ('VBP', 'Vật tư biện pháp',      'Temporary-Material', None, 4),
    ('VTH', 'Vật tư tiêu hao',       'Consumable',         None, 5),
    ('VTS', 'Sơn & xử lý bề mặt',    'Paint & Surface',    None, 6),
    ('VTP', 'Vật tư dự phòng',       'Spare-Material',     None, 7),
]
CHU_SANG_NHOM = {chu: ma for ma, _, _, chu, _ in NHOM if chu}

# Nhóm con của VTC, chỉ dự án 095 dùng.
NHOM_CON = [('VTC01', 'Thép kết cấu'), ('VTC02', 'Thép ống & phụ kiện'),
            ('VTC03', 'Vật tư khác'),  ('VTC04', 'Vật tư hàn & bu lông')]

# Số đối chiếu lấy từ tệp Excel — KHÔNG lấy từ CSDL.
MONG_090 = {'VTC': 137, 'VPK': 134, 'VDK': 166}

MA_DONG_PR = re.compile(r'^I\d{2}-', re.I)
CHU_PHAN_DOAN = re.compile(r'^[A-Z]\.?$')
MA_NHOM_095 = re.compile(r'^(V[A-Z]{2})(\d{0,2})$')


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(GOC / 'backend' / '.env', encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def doc_090():
    """Đọc hàng phân đoạn của PR 090 → {mã dòng: mã nhóm}."""
    if not PR_090.exists():
        sys.exit(f'Không thấy tệp PR 090: {PR_090}')
    ws = openpyxl.load_workbook(PR_090, data_only=True, read_only=True)['REV43']
    ra, chu_hien, doan = {}, None, []
    for r in ws.iter_rows(min_row=1, max_row=ws.max_row, max_col=3, values_only=True):
        a = str(r[0]).strip() if r[0] else ''
        b = str(r[1]).strip() if r[1] else ''
        if CHU_PHAN_DOAN.fullmatch(a) and b:
            chu_hien = a.rstrip('.')
            doan.append((chu_hien, b))
            continue
        if MA_DONG_PR.match(a) and chu_hien:
            nhom = CHU_SANG_NHOM.get(chu_hien)
            if not nhom:
                sys.exit(f'HUỶ: PR 090 có phân đoạn "{chu_hien}" chưa ánh xạ sang nhóm nào')
            ra[a] = nhom
    print(f'   PR 090: {len(doan)} phân đoạn · {len(ra)} dòng vật tư')
    for chu, ten in doan:
        print(f'      {chu}  {ten[:56]}  → {CHU_SANG_NHOM[chu]}')
    return ra


def nhom_095(item_code):
    """I95-VTC01-001 → ('VTC', 'VTC01'). I95-VPK-019 → ('VPK', None)."""
    p = (item_code or '').strip().upper().split('-')
    if len(p) < 2:
        return None, None
    m = MA_NHOM_095.fullmatch(p[1])
    if not m:
        return None, None
    goc, so = m.group(1), m.group(2)
    return goc, (p[1] if so else None)


def main():
    print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để ghi thật')
    ban_do_090 = doc_090()

    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute('''SELECT d."itemCode", p.code
                     FROM "PrDetail" d
                     JOIN "PurchaseRequisition" r ON r.id = d."prId"
                     JOIN "Project" p ON p.id = r."projectId"''')
    dong = cur.fetchall()
    print(f'\n   CSDL: {len(dong):,} dòng PR')

    gan, thieu = {}, []
    for item, du_an in dong:
        if du_an.endswith('090'):
            g, s = ban_do_090.get(item), None
        else:
            g, s = nhom_095(item)
        if g:
            gan[item] = (g, s)
        else:
            thieu.append((du_an, item))

    dem = collections.Counter(g for g, _ in gan.values())
    dem_con = collections.Counter(s for _, s in gan.values() if s)
    print(f'   Gán được: {len(gan):,}/{len(dong):,}')
    for ma, ten, _, _, _ in NHOM:
        if dem[ma]:
            print(f'      {ma:5} {ten:22} {dem[ma]:4}')
    print('   Nhóm con (chỉ 095):', dict(dem_con))

    if thieu:
        print(f'\n   ⚠ {len(thieu)} dòng KHÔNG gán được:')
        for du_an, item in thieu[:10]:
            print(f'        {du_an}  {item}')
        sys.exit('HUỶ: còn dòng chưa phân nhóm — không ghi một nửa.')

    # ── Chốt 1: 090 phải khớp ĐÚNG số đếm trong tệp Excel ────────────────────
    d090 = collections.Counter(
        gan[i][0] for i, du in dong if du.endswith('090') and i in gan)
    if dict(d090) != MONG_090:
        sys.exit(f'HUỶ: 090 đếm được {dict(d090)}, tệp Excel nói {MONG_090}')
    print(f'\n   ✓ chốt 1 — 090 khớp tệp Excel: {MONG_090}')

    # ── Chốt 2: tổng phải bằng số dòng ───────────────────────────────────────
    if sum(dem.values()) != len(dong):
        sys.exit(f'HUỶ: tổng nhóm {sum(dem.values())} ≠ số dòng {len(dong)}')
    print(f'   ✓ chốt 2 — tổng {sum(dem.values()):,} = số dòng {len(dong):,}')

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    try:
        # ── Bảy nhóm ─────────────────────────────────────────────────────────
        for ma, ten, ten_en, chu, tt in NHOM:
            cur.execute('''INSERT INTO "MaterialGroup" (id, code, name, "nameEn", letter, "sortOrder")
                           VALUES (%s,%s,%s,%s,%s,%s)
                           ON CONFLICT (code) DO UPDATE
                             SET name=EXCLUDED.name, "nameEn"=EXCLUDED."nameEn",
                                 letter=EXCLUDED.letter, "sortOrder"=EXCLUDED."sortOrder"''',
                        (f'grp_{ma.lower()}', ma, ten, ten_en, chu, tt))
        # ── Nhóm con của VTC ─────────────────────────────────────────────────
        cur.execute('SELECT id FROM "MaterialGroup" WHERE code=%s', ('VTC',))
        id_vtc = cur.fetchone()[0]
        for i, (ma, ten) in enumerate(NHOM_CON, 1):
            cur.execute('''INSERT INTO "MaterialSubGroup" (id, "groupId", code, name, "sortOrder")
                           VALUES (%s,%s,%s,%s,%s)
                           ON CONFLICT (code) DO UPDATE
                             SET name=EXCLUDED.name, "groupId"=EXCLUDED."groupId"''',
                        (f'sub_{ma.lower()}', id_vtc, ma, ten, i))

        # ── Điền vào từng dòng PR ────────────────────────────────────────────
        cur.executemany('''UPDATE "PrDetail"
                              SET "materialGroupCode"=%s, "materialSubGroupCode"=%s,
                                  "updatedAt"=now()
                            WHERE "itemCode"=%s''',
                        [(g, s, i) for i, (g, s) in gan.items()])

        # ── Kiểm NGAY TRONG giao dịch ────────────────────────────────────────
        cur.execute('SELECT count(*) FROM "PrDetail" WHERE "materialGroupCode" IS NULL')
        con_trong = cur.fetchone()[0]
        if con_trong:
            raise RuntimeError(f'còn {con_trong} dòng chưa có nhóm')
        cur.execute('''SELECT d."materialGroupCode", count(*) FROM "PrDetail" d
                         JOIN "PurchaseRequisition" r ON r.id=d."prId"
                         JOIN "Project" p ON p.id=r."projectId"
                        WHERE p.code LIKE %s GROUP BY 1''', ('%090',))
        sau = dict(cur.fetchall())
        if sau != MONG_090:
            raise RuntimeError(f'sau khi ghi, 090 ra {sau}, tệp Excel nói {MONG_090}')
        cn.commit()
    except Exception as e:                                   # noqa: BLE001
        cn.rollback()
        sys.exit(f'HUỶ, đã hoàn tác toàn bộ: {e}')

    print(f'\n   ✓ ghi xong {len(gan):,} dòng · {len(NHOM)} nhóm · {len(NHOM_CON)} nhóm con')


if __name__ == '__main__':
    main()
