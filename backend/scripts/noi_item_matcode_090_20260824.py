#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
noi_item_matcode_090_20260824.py — NỐI 437 VẬT TƯ 090 VỚI KHO MÃ CHUNG

Anh Hưng: "Mã vật tư có kho chung rồi, em cấp mã cho 090 đi."

Đây là bước ĐỨNG TRƯỚC việc cấp mã. Trình đề xuất mã (de_xuat_cap_ma) đọc bảng
da_noi_item_matcode và chỉ xử lý dòng ket_qua='CHUA-CO-MA'. Với 095 bảng này do
phòng dự án bóc sẵn thành tệp 095-BANG-NOI-ITEM-MATCODE.tsv (546 dòng); dự án 090
KHÔNG có tệp tương đương nên phải tự dựng.

CÁCH NỐI — bằng VÂN TAY VẬT TƯ, không so chuỗi
  So tên thì hỏng ngay: "Thép tấm 10x2000x12000" và "PL10x2000x12000-SS400" là
  một món nhưng không chung một ký tự nào đáng kể. Vân tay quy cả hai về
  <LOẠI>|<CỠ>|<MÁC>|<VẬT LIỆU> nên khớp được.

BỐN KẾT QUẢ (giữ đúng bộ giá trị 095 đang dùng, để hai dự án dùng chung màn hình)
  NOI-DUY-NHAT : đúng 1 mã trong kho cùng vân tay  → máy nối, ghi thẳng mat_code
  DA-UNG-VIEN  : từ 2 mã trở lên cùng vân tay      → người chọn, không tự quyết
  CHUA-CO-MA   : không mã nào                       → sang bước cấp mã mới
  (CAP-MOI do bước cấp mã ghi vào sau, không sinh ở đây)

Chạy:
    python3 backend/scripts/noi_item_matcode_090_20260824.py            # thử
    python3 backend/scripts/noi_item_matcode_090_20260824.py --ghi      # ghi
    ... --du-an 095   # dùng lại cho dự án khác
"""
import collections
import io
import json
import os
import sys

import psycopg2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_van_tay import van_tay

GHI = '--ghi' in sys.argv
MA_DA = sys.argv[sys.argv.index('--du-an') + 1] if '--du-an' in sys.argv else '090'
NGUON_TEP = f'PR-{MA_DA}-REV43' if MA_DA == '090' else f'PR-{MA_DA}'


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env'),
                 encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()

print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để ghi thật')
print(f'   Dự án {MA_DA}\n')

# ── 1. Vân tay của KHO MÃ CHUNG ────────────────────────────────────────────
# Mã không có tên thì không tính được vân tay — đó là 7.159 mã lịch sử chỉ có mã
# trơn, không mô tả. Bỏ qua, và ĐẾM ra để biết mình đang không với tới bao nhiêu.
cur.execute('SELECT "matCode", name, "nameKetoan" FROM "MatCode"')
kho = collections.defaultdict(list)        # vân tay ĐẦY ĐỦ  → [mã]
kho_khong_mac = collections.defaultdict(list)  # LOẠI|CỠ|VẬT LIỆU → [mã] (kho chưa ghi mác)
kho_khong_ten = 0
for ma, ten, tenkt in cur.fetchall():
    t = ten if ten and ten != '(chưa có tên)' else (tenkt or '')
    if not t.strip():
        kho_khong_ten += 1
        continue
    v, loai, co, mac, vl = van_tay(t)
    if not v:
        continue
    kho[v].append(ma)
    # Kho chung ghi tên KHÔNG kèm mác: "Thép tấm 10x2000x6000", "Bu lông M10x20".
    # Món của PR thì có mác ("1.0577/A36") nên vân tay đầy đủ KHÔNG BAO GIỜ khớp.
    # Mác trống trong sổ nghĩa là CHƯA GHI, không phải "không có mác" — nên dựng
    # thêm khoá nới, bỏ chiều mác, và chỉ dùng nó để ĐỀ XUẤT ứng viên cho người
    # xác nhận, tuyệt đối không tự nối.
    if not mac:
        kho_khong_mac[f'{loai}|{co}|{vl}'].append(ma)
print(f'   kho mã chung : {sum(len(v) for v in kho.values())} mã tính được vân tay '
      f'({len(kho)} vân tay khác nhau) · {kho_khong_ten} mã không có tên')
print(f'                  trong đó {sum(len(v) for v in kho_khong_mac.values())} mã CHƯA GHI MÁC '
      f'({len(kho_khong_mac)} khoá nới)')

# ── 2. Vân tay của vật tư trong PR ─────────────────────────────────────────
cur.execute("""SELECT d."itemCode", d."itemName", d.profile, d.grade, d.uom
                 FROM "PrDetail" d
                 JOIN "PurchaseRequisition" r ON r.id = d."prId"
                 JOIN "Project" p ON p.id = r."projectId"
                WHERE p.code LIKE %s ORDER BY d."itemCode" """, (f'%-{MA_DA}',))
pr = cur.fetchall()
if not pr:
    sys.exit(f'DỪNG — không thấy dòng PR nào của dự án {MA_DA}')

rows, dem = [], collections.Counter()
khong_van_tay = []
for item, ten, prof, grade, uom in pr:
    # Quy cách là căn cứ chính; tên chỉ để bổ nghĩa. Ghép cả mác vào vì vân tay
    # có chiều MÁC — thiếu nó thì thép SS400 và A387 gộp làm một.
    v, loai, co, mac, vl = van_tay(f'{ten or ""} {grade or ""}', prof)
    ung_vien = kho.get(v, []) if v else []
    noi = kho_khong_mac.get(f'{loai}|{co}|{vl}', []) if v else []

    if not v:
        khong_van_tay.append(item)
        kq, mat_code, ghi = 'CHUA-CO-MA', None, 'không tính được vân tay từ quy cách'
    elif len(ung_vien) == 1:
        kq, mat_code, ghi = 'NOI-DUY-NHAT', ung_vien[0], f'vân tay {v}'
    elif len(ung_vien) > 1:
        kq, mat_code, ghi = 'DA-UNG-VIEN', None, f'vân tay {v} — {len(ung_vien)} mã cùng vân tay'
    elif noi:
        # Khớp cỡ và vật liệu, nhưng sổ chưa ghi mác nên KHÔNG dám tự nối:
        # cùng cỡ khác mác là hai vật tư khác nhau về mua sắm.
        ung_vien = noi
        kq, mat_code, ghi = ('DA-UNG-VIEN', None,
                             f'{loai}|{co}|{vl} — {len(noi)} mã khớp cỡ, sổ CHƯA GHI MÁC; '
                             f'PR ghi mác "{mac or grade or "?"}" — cần người xác nhận')
    else:
        kq, mat_code, ghi = 'CHUA-CO-MA', None, f'vân tay {v} — kho chung chưa có'

    dem[kq] += 1
    rows.append((MA_DA, item, item.split('-')[1][:1] if '-' in item else None,
                 prof, grade, kq, mat_code,
                 json.dumps(ung_vien, ensure_ascii=False),
                 ghi,
                 'MAY-NOI' if kq == 'NOI-DUY-NHAT' else 'CHO-DUYET',
                 NGUON_TEP))

print(f'   vật tư PR    : {len(pr)} dòng')
for k in ('NOI-DUY-NHAT', 'DA-UNG-VIEN', 'CHUA-CO-MA'):
    print(f'      {k:14} {dem[k]:4}')
if khong_van_tay:
    print(f'   trong đó {len(khong_van_tay)} dòng không tính được vân tay, ví dụ: '
          + ', '.join(khong_van_tay[:5]))

if not GHI:
    print('\n○  Chạy thử — chưa ghi gì.')
    sys.exit()

# ── 3. Ghi ─────────────────────────────────────────────────────────────────
# Chỉ xoá đúng dự án này. KHÔNG đụng dòng của dự án khác.
cur.execute('DELETE FROM da_noi_item_matcode WHERE du_an = %s', (MA_DA,))
xoa = cur.rowcount
cur.executemany(
    """INSERT INTO da_noi_item_matcode
         (du_an, item, phan_muc, profile, grade, ket_qua, mat_code, ung_vien,
          ghi_chu, trang_thai, nguon_tep)
       VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""", rows)

cur.execute('SELECT count(*) FROM da_noi_item_matcode WHERE du_an = %s', (MA_DA,))
n = cur.fetchone()[0]
if n != len(rows):
    cn.rollback()
    sys.exit(f'HUỶ — ghi {n} dòng nhưng dựng được {len(rows)}')

# Chốt: mã nối được phải CÓ THẬT trong kho chung.
cur.execute("""SELECT count(*) FROM da_noi_item_matcode n
                WHERE n.du_an = %s AND n.mat_code IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = n.mat_code)""",
            (MA_DA,))
mo_coi = cur.fetchone()[0]
if mo_coi:
    cn.rollback()
    sys.exit(f'HUỶ — {mo_coi} dòng nối vào mã không có trong kho chung')

cn.commit()
print(f'\n   ✓ xoá {xoa} dòng cũ · ghi {n} dòng cho dự án {MA_DA}')
