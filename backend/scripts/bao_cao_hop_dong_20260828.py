#!/usr/bin/env python3
"""
bao_cao_hop_dong_20260828.py — báo cáo CÓ GÌ / THIẾU GÌ cho từng hợp đồng.

Anh Hưng 28/08/2026: "Khi OCR các hợp đồng, em trả anh báo cáo chi tiết bao gồm phần có,
chưa có thông tin để anh còn đi tìm nguồn bổ sung."

Khác đợt PR: bản scan hợp đồng KHÔNG in tên tệp gốc ở chân trang (chỉ 1/113 tệp có),
nên không chỉ thẳng được bản Excel. Thay vào đó nêu đích danh TỪNG TRƯỜNG còn thiếu,
để anh biết cần tìm bổ sung thứ gì chứ không phải mở lại cả 113 tệp.

Cột THIẾU GÌ xếp theo mức nặng: thiếu bảng hàng → thiếu tổng → lệch tổng → thiếu NCC.
"""
import json, collections
from pathlib import Path

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

def main():
    ds = json.loads((TM / 'hop_dong_ngan_boc.json').read_text())
    hang = []
    for r in ds:
        h = r['hang'] or []
        kiem = [x for x in h if x['nhan_khop']]
        tong = r['tong_bang_chu'] if r['doi_chieu'] in ('KHỚP', 'CHỈ CÓ BẰNG CHỮ') else r['tong_bang_so']
        cong = sum(x['thanh_tien'] for x in h) if h else None

        # Xếp mức GIỐNG HỆT bộ nạp — nếu hai bên xếp khác nhau thì báo cáo nói một
        # đằng, sổ ghi một nẻo. Thứ tự phải là: A trước, rồi B, còn lại C.
        muc, lech = 'C', ''
        khop_tong = False
        if h and tong and cong:
            for he in (1, 1.1, 1.08):
                if abs(cong * he - tong) <= max(1000, 0.02 * tong): khop_tong = True; break
            if not khop_tong:
                lech = f'{round(cong - tong):+,}'.replace(',', '.') + ' đ'
        if khop_tong:                                  muc = 'A'
        elif h and all(x['nhan_khop'] for x in h):     muc = 'B'

        thieu = []
        if not h:                     thieu.append('KHÔNG CÓ BẢNG HÀNG HOÁ — cần bản hợp đồng đầy đủ')
        if not tong:                  thieu.append('không đọc được tổng tiền')
        if lech:                      thieu.append(f'cộng dòng LỆCH tổng {lech}')
        if h and len(kiem) < len(h):  thieu.append(f'{len(h)-len(kiem)}/{len(h)} dòng chưa kiểm được số')
        if not r['so_hop_dong']:      thieu.append('không có số hợp đồng')
        if not r['ngay']:             thieu.append('không có ngày ký')
        if not r['mst']:              thieu.append('không có MST bên bán')
        if r['doi_chieu'] == 'LỆCH':  thieu.append('tổng bằng SỐ khác tổng bằng CHỮ')

        co = []
        if r['so_hop_dong']: co.append('số HĐ')
        if r['ngay']:       co.append('ngày ký')
        if r['mst']:        co.append('MST')
        if tong:            co.append('tổng tiền')
        if kiem:            co.append(f'{len(kiem)} dòng hàng đã kiểm')

        hang.append({
            'muc': muc, 'ten': r['ten'], 'so_hd': r['so_hop_dong'] or '',
            'ngay': r['ngay'] or '', 'mst': r['mst'] or '',
            'tong': f'{round(tong):,}'.replace(',', '.') if tong else '',
            'doi_chieu': r['doi_chieu'],
            'dong': len(h), 'dong_kiem': len(kiem),
            'co': ' · '.join(co) or '(không đọc được gì)',
            'thieu': ' · '.join(thieu) or '(đủ)',
            'trang': r['so_trang'], 'nguon': r['nguon'], 'tep': r['tep'],
        })

    hang.sort(key=lambda x: ({'A': 0, 'B': 1, 'C': 2}[x['muc']], -x['dong'], x['ten']))
    cot = ['muc', 'so_hd', 'ngay', 'mst', 'tong', 'doi_chieu', 'dong', 'dong_kiem',
           'co', 'thieu', 'trang', 'nguon', 'ten', 'tep']
    dau = ['MỨC TIN', 'SỐ HỢP ĐỒNG', 'NGÀY KÝ', 'MST', 'TỔNG TIỀN', 'SỐ↔CHỮ',
           'DÒNG HÀNG', 'DÒNG ĐÃ KIỂM', 'CÓ GÌ', 'THIẾU GÌ — CẦN TÌM BỔ SUNG',
           'TRANG', 'NGUỒN', 'TÊN TỆP', 'ĐƯỜNG DẪN']
    ra = ['\t'.join(dau)] + ['\t'.join(str(x[c]) for c in cot) for x in hang]
    (TM / 'BAO-CAO-HOP-DONG.tsv').write_text('\n'.join(ra))

    print(f'\n═══ BÁO CÁO {len(hang)} HỢP ĐỒNG ═══\n')
    for m, nhan in (('A', 'đã đối chiếu — cộng dòng ra đúng tổng'),
                    ('B', 'dòng qua phép nhân, chưa có tổng để đối'),
                    ('C', 'chỉ nạp được phần đầu')):
        g = [x for x in hang if x['muc'] == m]
        print(f'  MỨC {m} · {len(g):3} hợp đồng — {nhan}')
    print()
    # Đếm theo NHÃN CỐ ĐỊNH, không cắt chuỗi kiểu tuỳ hứng — cắt chuỗi cho ra
    # "cộng dòng", "không có", "tổng bằng", đọc lên không hiểu là thiếu cái gì.
    NHAN = [('KHÔNG CÓ BẢNG HÀNG HOÁ', 'không có bảng hàng hoá → cần bản hợp đồng đầy đủ'),
            ('cộng dòng LỆCH tổng',     'cộng dòng lệch tổng → cần soát lại số'),
            ('không đọc được tổng',     'không đọc được tổng tiền'),
            ('tổng bằng SỐ khác',       'tổng bằng số khác tổng bằng chữ'),
            ('dòng chưa kiểm được số',  'còn dòng chưa kiểm được số'),
            ('không có số hợp đồng',    'thiếu số hợp đồng'),
            ('không có ngày ký',        'thiếu ngày ký'),
            ('không có MST',            'thiếu MST bên bán')]
    print('  THIẾU GÌ — đếm theo loại:')
    for khoa, nhan in NHAN:
        n = sum(1 for x in hang if khoa in x['thieu'])
        if n: print(f'     {n:3}  {nhan}')
    print(f'\n✓ ghi {TM / "BAO-CAO-HOP-DONG.tsv"}')

main()
