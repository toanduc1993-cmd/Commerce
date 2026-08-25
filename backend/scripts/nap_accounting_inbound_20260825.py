#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
nap_accounting_inbound_20260825.py — NẠP LỊCH SỬ NHẬP KHO KẾ TOÁN VÀO "AccountingInbound"

Anh Hưng: "Phần đề xuất nhà cung cấp của anh đâu rồi."

TÍNH NĂNG CÓ SẴN VÀ DỰNG TỐT, nhưng TỐI vì thiếu hai thứ:
  1. "PrDetail"."materialFamily" NULL cả 995 dòng  → đã vá bằng phan_ho_vat_tu
  2. "AccountingInbound" 0 DÒNG                     → tệp này vá nốt

canHoiGiaController xếp hạng NCC bằng lịch sử giao dịch THẬT trong bảng đó —
bảng rỗng thì mọi gợi ý đều rỗng, dù ánh xạ họ→nhóm NCC có đúng đến đâu.
Chính chú thích của controller ghi ánh xạ ấy "rút từ 432 tỷ đồng lịch sử nhập
kho thật", tức là nó ĐÃ từng có dữ liệu ở một môi trường khác; ở đây thì chưa.

NGUỒN: 00.DATA/KE-TOAN/CT NK theo NCCCT VT.xlsx — cùng tệp đã dùng để lấy 5.323
tên vật tư hôm nay. "BẢNG KÊ PHIẾU NHẬP (DẠNG CHI TIẾT VẬT TƯ)" từ 01/01/2022.

CỘT (tiêu đề ở dòng 7, dữ liệu từ dòng 8):
    B Ngày ct → docDate      C Số ct   → docNo        E Mã khách → vendorAcctCode
    F Tên khách → vendorNameRaw         G Diễn giải → note
    H Mã vật tư → matCode    I Tên vật tư → matNameRaw   J Đvt → uom
    K Kho hàng → warehouse   N Số lượng → qty   O Giá → unitPrice   P Tiền → amount

NỐI SANG NHÀ CUNG CẤP: "Vendor"."accountingCode" = cột E. Sổ có 279/310 NCC mang
mã kế toán. Dòng nào không nối được vẫn NẠP (vendorId NULL) — nó vẫn là lịch sử
có thật, chỉ là chưa gắn được vào ai; xoá đi là mất dữ liệu.

CHỈ ĐỌC vault. Nạp lại nhiều lần không nhân đôi: xoá theo source trước khi ghi.

Chạy: python3 backend/scripts/nap_accounting_inbound_20260825.py [--ghi]
"""
import collections
import io
import os
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

import openpyxl
import psycopg2

GHI = '--ghi' in sys.argv
GOC = Path(__file__).resolve().parents[2]
SO = (GOC.parent / 'IBSHI' / 'mua-hang' / '00.DATA' / 'KE-TOAN' / 'CT NK theo NCCCT VT.xlsx')
NGUON = 'KE_TOAN_NK_20260825'
DONG_DAU = 8
# đánh số từ 0: B=1 C=2 E=4 F=5 G=6 H=7 I=8 J=9 K=10 N=13 O=14 P=15
C_NGAY, C_SOCT, C_MAKH, C_TENKH, C_DG, C_MAVT, C_TENVT, C_DVT, C_KHO = 1, 2, 4, 5, 6, 7, 8, 9, 10
C_SL, C_GIA, C_TIEN = 13, 14, 15


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(GOC / 'VẬT TƯ' / 'backend' / '.env', encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def gon(s):
    return ' '.join(unicodedata.normalize('NFC', str(s or '')).split())


def so(x):
    if x in (None, ''):
        return None
    try:
        return float(str(x).replace(',', '').replace(' ', ''))
    except ValueError:
        return None


def ngay(x):
    if isinstance(x, datetime):
        return x
    s = gon(x)
    for k in ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d', '%d/%m/%Y'):
        try:
            return datetime.strptime(s[:19], k)
        except ValueError:
            pass
    return None


def main():
    if not SO.exists():
        sys.exit(f'Không thấy sổ kế toán: {SO}')

    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute('SELECT "accountingCode", id FROM "Vendor" WHERE "accountingCode" IS NOT NULL')
    ncc = {gon(a).upper(): b for a, b in cur.fetchall()}
    print(f'NCC có mã kế toán: {len(ncc):,}')

    ws = openpyxl.load_workbook(SO, data_only=True, read_only=True)['Sheet1']
    hang, bo, dem = [], collections.Counter(), collections.Counter()
    for r in ws.iter_rows(min_row=DONG_DAU, values_only=True):
        d = ngay(r[C_NGAY])
        tien = so(r[C_TIEN])
        makh = gon(r[C_MAKH]).upper()
        if d is None:
            bo['không đọc được ngày'] += 1
            continue
        if tien is None or tien == 0:
            bo['tiền rỗng hoặc bằng 0'] += 1
            continue
        vid = ncc.get(makh)
        dem['nối được NCC' if vid else 'KHÔNG nối được NCC'] += 1
        hang.append((gon(r[C_SOCT]), d, makh or None, gon(r[C_TENKH]) or None,
                     gon(r[C_MAVT]) or None, gon(r[C_TENVT]) or None, gon(r[C_DVT]) or None,
                     gon(r[C_KHO]) or None, so(r[C_SL]), so(r[C_GIA]), tien,
                     gon(r[C_DG]) or None, vid, NGUON))

    tong = sum(x[10] for x in hang)
    print(f'Dòng nạp được : {len(hang):,} · tổng tiền {tong:,.0f} đ')
    for k, v in bo.most_common():
        print(f'   bỏ: {k:26} {v:6,}')
    for k, v in dem.most_common():
        print(f'   {k:26} {v:6,}')

    nam = collections.Counter(x[1].year for x in hang)
    print('   theo năm: ' + ' · '.join(f'{k} {v:,}' for k, v in sorted(nam.items())))

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cur.execute('DELETE FROM "AccountingInbound" WHERE source = %s', (NGUON,))
    xoa = cur.rowcount
    cur.executemany("""
      INSERT INTO "AccountingInbound"
        ("docNo","docDate","vendorAcctCode","vendorNameRaw","matCode","matNameRaw","uom",
         "warehouse",qty,"unitPrice",amount,note,"vendorId",source,"createdAt")
      VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
      ON CONFLICT DO NOTHING""", hang)

    cur.execute('SELECT count(*), sum(amount), count("vendorId") FROM "AccountingInbound"')
    n, t, nv = cur.fetchone()
    # Ràng buộc AccountingInbound_dedupe_key coi (docNo, docDate, matCode, qty, amount)
    # là khoá nhận dạng một dòng. Sổ kế toán có 78 khoá lặp / 82 dòng dư trên 15.194
    # (0,54%) — nhìn tay thì là khoản chi phí tách thành nhiều dòng giống hệt nhau.
    # KHÔNG gỡ chốt vì 0,54% trên một tính năng xếp hạng; bỏ qua và BÁO RÕ số dòng rơi.
    if n < len(hang):
        print(f'   ⓘ {len(hang)-n:,} dòng bị chốt chống trùng loại bỏ '
              f'(khoá docNo+docDate+matCode+qty+amount lặp trong chính sổ gốc)')
    cn.commit()
    print(f'\n   ✓ xoá {xoa:,} dòng cũ · ghi {n:,} dòng · {t:,.0f} đ · '
          f'{nv:,} dòng nối được nhà cung cấp')


if __name__ == '__main__':
    main()
