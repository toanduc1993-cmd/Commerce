#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
nap_pr_090_20260824.py — NẠP PR DỰ ÁN 25-BRA-I-090

Nguồn  : 05. PR-CAC-DU-AN/90. 25-BRA-I090-13105 &13164 NE:6.PURCHASE REQUESITION (PR)/
         6.PURCHASE REQUESITION (PR) - I/I-090-ENG-001-REV43(PR).xlsx
Đích   : Project → PurchaseRequisition → PrDetail

VÌ SAO LẤY REV43 (bản cuối) chứ không phải bản khác
  Với 095 bản chuẩn là REV40 chứ không phải bản cuối, nên phải kiểm chứ không
  mặc định. Đã kiểm ba việc:
    · REV43 mới nhất theo cả số REV lẫn ngày sửa (25/07/2026).
    · REV43 có 437 mã, REV42 có 436 — thêm đúng 1 mã I90-A134, KHÔNG mất mã nào.
    · REV43 bị xoá sheet ẩn DATA nên sinh 972 ô #REF!, NHƯNG toàn bộ nằm ở cột
      BH..BR (khối "KHỐI LƯỢNG ĐÃ PHA CẮT"). Cột A..O — đúng phần nạp — sạch.
  Nếu sau này cần bảng pha cắt thì phải lấy từ REV42, ghi lại ở đây để khỏi quên.

DANH TÍNH DỰ ÁN — đã kiểm tận ô, không suy từ tên thư mục
  D5 = "Project Code/ Mã dự án: 25-BRA-I-090"
  A7 = "Client/ Khách hàng: BRADEN EUROPE B.V"
  J6 = "Ref. No/ Mã tài liệu: I-090-ENG-001-REV 43(PR)"
  Quét cả REV42 lẫn REV43: KHÔNG ô nào chứa chữ "VPI".
  (Trong vault có thư mục "25-VPI-I-090" và chị Ngần có thư mục "01. DỰ ÁN
   25-VPI-I-090" — cả hai là lỗi đánh máy, ruột đều ghi 25-BRA-I-090.)

BỐ CỤC TỆP
  d9-d11 : ba dòng tiêu đề (gộp ô)
  d12    : nhóm A. Main-Material        ← dòng TỔNG PHỤ, phải loại
  d13-149: vật tư nhóm A
  d150   : nhóm B. Accessory-Material   ← TỔNG PHỤ
  d151-284: vật tư nhóm B
  d285   : nhóm C. Packing-Material     ← TỔNG PHỤ
  d286-451: vật tư nhóm C
  d452+  : chân biểu mẫu (chữ ký, ghi chú)

  Cột: A mã · B mô tả · C quy cách · D mác · E đvt · F đơn trọng
       G/H số lượng+kg tinh · I/J đã dự trù · K/L dự trù lần này · M/N tổng · O ghi chú

CHẠY
    python3 backend/scripts/nap_pr_090_20260824.py            # thử, không ghi
    python3 backend/scripts/nap_pr_090_20260824.py --ghi      # ghi thật
"""
import os
import re
import sys
import unicodedata
from pathlib import Path

import openpyxl
import psycopg2
import psycopg2.extras

GOC = Path(__file__).resolve().parents[2]
VAULT = GOC.parent / 'IBSHI' / 'mua-hang'
TEP_PR = (VAULT / '05. PR-CAC-DU-AN'
          / '90. 25-BRA-I090-13105 &13164 NE:6.PURCHASE REQUESITION (PR)'
          / '6.PURCHASE REQUESITION (PR) - I' / 'I-090-ENG-001-REV43(PR).xlsx')

MA_DU_AN = '25-BRA-I-090'
TEN_DU_AN = 'BRADEN EUROPE B.V — GHAZLAN HAJR/SA'
KHACH = 'BRADEN EUROPE B.V'
MA_PR = 'PR-090-REV43'
REF_NO = 'I-090-ENG-001-REV 43(PR)'

# Năm dạng mã CÓ THẬT, đã liệt kê hết chứ không nới regex theo cảm tính:
#   165× I90-C#      (I90-C1)        134× I90-A#   (I90-A1)
#   134× I90-B#      (I90-B1)          3× I90-A#A  (I90-A5A)
#     1× I90-C#-A    (I90-C87-A)  ← chỉ một mã, và chính nó làm hụt 1 dòng
# Khác 095 (I95-VTC01-004 ba đoạn cố định) — đây đúng chỗ regex của trình nạp
# báo giá đang trượt 0/238 ô trên tracker 090.
MA_ITEM = re.compile(r'^I90-[A-Z]+\d+[A-Z]?(-[A-Z0-9]+)?$', re.I)
DONG_NHOM = re.compile(r'^[A-Z]\.$')

DONG_DAU = 13
DONG_CUOI = 451


def chuoi(v):
    if v is None:
        return None
    s = unicodedata.normalize('NFC', str(v)).strip()
    s = ' '.join(s.split())
    return s or None


def so(v):
    if v is None or v == '':
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace(' ', '').replace(',', '')
    try:
        return float(s)
    except ValueError:
        return 0.0


def doc_pr():
    """Bóc REV43 thành danh sách dòng vật tư. Loại dòng nhóm và dòng trống."""
    if not TEP_PR.exists():
        sys.exit(f'Không thấy tệp PR: {TEP_PR}')
    ws = openpyxl.load_workbook(TEP_PR, data_only=True)['REV43']

    # Kiểm danh tính TRƯỚC khi bóc. Sai dự án thì dừng, không nạp nhầm.
    d5 = chuoi(ws['D5'].value) or ''
    if MA_DU_AN not in d5:
        sys.exit(f'DỪNG — ô D5 không ghi {MA_DU_AN}: {d5!r}')

    nhom_hien_tai = None
    ket, bo_qua = [], []
    for r in range(DONG_DAU - 1, DONG_CUOI + 1):
        a = chuoi(ws.cell(r, 1).value)
        if not a:
            continue
        if DONG_NHOM.match(a):
            nhom_hien_tai = a.rstrip('.')
            bo_qua.append((r, a, 'dòng nhóm / tổng phụ'))
            continue
        if not MA_ITEM.match(a):
            bo_qua.append((r, a[:40], 'không khớp khuôn mã'))
            continue
        ket.append({
            'item': a.upper(),
            'nhom': nhom_hien_tai,
            'mo_ta': chuoi(ws.cell(r, 2).value),
            'profile': chuoi(ws.cell(r, 3).value),
            'grade': chuoi(ws.cell(r, 4).value),
            'dvt': chuoi(ws.cell(r, 5).value) or 'kg',
            'don_trong': so(ws.cell(r, 6).value),
            'net_qty': so(ws.cell(r, 7).value),
            'net_kg': so(ws.cell(r, 8).value),
            'prev_qty': so(ws.cell(r, 9).value),
            'prev_kg': so(ws.cell(r, 10).value),
            'lan_nay_qty': so(ws.cell(r, 11).value),
            'lan_nay_kg': so(ws.cell(r, 12).value),
            'total_qty': so(ws.cell(r, 13).value),
            'total_kg': so(ws.cell(r, 14).value),
            'ghi_chu': chuoi(ws.cell(r, 15).value),
            'dong_sheet': r,
        })
    return ket, bo_qua


def main():
    ghi = '--ghi' in sys.argv
    dong, bo_qua = doc_pr()

    print(f'Tệp   : {TEP_PR.name}')
    print(f'Dự án : {MA_DU_AN} — {KHACH}')
    print(f'Bóc được : {len(dong)} dòng vật tư')
    theo_nhom = {}
    for d in dong:
        theo_nhom[d['nhom']] = theo_nhom.get(d['nhom'], 0) + 1
    print('  theo nhóm :', ', '.join(f'{k}={v}' for k, v in sorted(theo_nhom.items())))
    print(f'Bỏ qua   : {len(bo_qua)} dòng')
    for r, a, ly in bo_qua:
        print(f'    d{r}: {a!r} — {ly}')

    ma = [d['item'] for d in dong]
    if len(set(ma)) != len(ma):
        trung = [m for m in set(ma) if ma.count(m) > 1]
        sys.exit(f'DỪNG — mã trùng trong PR: {trung}')

    if not ghi:
        print('\n(thử — chưa ghi gì. Thêm --ghi để nạp thật)')
        return

    url = None
    for l in (GOC / 'backend' / '.env').read_text().splitlines():
        if l.startswith('DATABASE_URL='):
            url = l.split('=', 1)[1].strip().strip('"').strip("'")
    if not url:
        sys.exit('Không tìm thấy DATABASE_URL')

    # CSDL này chạy server_encoding = SQL_ASCII. Không đặt client_encoding
    # thì psycopg2 mặc định ASCII và chết ngay ở chữ tiếng Việt đầu tiên.
    with psycopg2.connect(url) as cn:
        cn.set_client_encoding('UTF8')
        with cn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute('SELECT id FROM "Project" WHERE code = %s', (MA_DU_AN,))
            r = cur.fetchone()
            if r:
                du_an_id = r['id']
                print(f'\nDự án đã có: {du_an_id}')
            else:
                cur.execute(
                    'INSERT INTO "Project" (id, code, name, client, "refNo", status, '
                    '"createdAt", "updatedAt") '
                    'VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, now(), now()) RETURNING id',
                    (MA_DU_AN, TEN_DU_AN, KHACH, REF_NO, 'active'))
                du_an_id = cur.fetchone()['id']
                print(f'\nTạo dự án: {du_an_id}')

            cur.execute('SELECT id FROM "PurchaseRequisition" WHERE "prRef" = %s', (MA_PR,))
            r = cur.fetchone()
            if r:
                pr_id = r['id']
                cur.execute('DELETE FROM "PrDetail" WHERE "prId" = %s', (pr_id,))
                print(f'PR đã có ({pr_id}) — xoá {cur.rowcount} dòng cũ để nạp lại')
            else:
                # department NOT NULL. Ô A5 của PR ghi "Department/ Phòng:
                # ENGINEERING/ Thiết kế"; 095 đang dùng nhãn KY-THUAT nên giữ
                # cùng nhãn để hai dự án lọc được chung.
                cur.execute(
                    'INSERT INTO "PurchaseRequisition" (id, "prRef", "projectId", '
                    'department, client, status, "docNo", "revNo", "createdAt", "updatedAt") '
                    'VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, %s, %s, now(), now()) '
                    'RETURNING id',
                    (MA_PR, du_an_id, 'KY-THUAT', KHACH, 'APPROVED', MA_PR, 43))
                pr_id = cur.fetchone()['id']
                print(f'Tạo PR: {MA_PR} — {pr_id}')

            for d in dong:
                cur.execute(
                    'INSERT INTO "PrDetail" (id, "prId", "itemCode", "itemName", profile, '
                    'grade, uom, "unitWeight", "netQty", "netWeight", "reqQty", "reqWeight", '
                    '"toBuyQty", "toBuyWeight", remarks, "createdAt", "updatedAt") '
                    'VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, '
                    '%s, %s, %s, now(), now())',
                    (pr_id, d['item'], d['mo_ta'] or d['profile'] or d['item'],
                     d['profile'], d['grade'], d['dvt'], d['don_trong'],
                     d['net_qty'], d['net_kg'],
                     d['total_qty'], d['total_kg'],      # req = tổng dự trù
                     d['total_qty'], d['total_kg'],      # toBuy = tổng dự trù, chưa trừ tồn
                     d['ghi_chu']))

            cur.execute('SELECT count(*) AS n FROM "PrDetail" WHERE "prId" = %s', (pr_id,))
            n = cur.fetchone()['n']
            if n != len(dong):
                cn.rollback()
                sys.exit(f'HUỶ — nạp {n} dòng nhưng bóc được {len(dong)}')
            cn.commit()
            print(f'\nĐã nạp {n} dòng PrDetail cho {MA_DU_AN}.')


if __name__ == '__main__':
    main()
