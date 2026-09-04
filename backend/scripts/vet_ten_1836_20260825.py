#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
vet_ten_1836_20260825.py — VÉT TÊN CHO 1.836 MÃ VÔ DANH, QUÉT TỪNG Ô TOÀN VAULT

Anh Hưng nhắc LẦN THỨ BA: "1836 mã còn lại lấy từ đâu được nữa không, nếu không
thì làm NGOẠI LỆ đi em."

Nên script này phải trả lời DỨT KHOÁT một trong hai, không được lửng lơ:
   · tìm ra tên  → điền, ghi rõ lấy ở tệp nào, dòng nào
   · vét hết mà không có → vào sổ ngoại lệ, có lý do, có ngày, có người đặt

ĐÃ TRUY ĐƯỢC GỐC TRƯỚC KHI QUÉT (đừng quét mù):
   Cả 1.836 mã đều vào CSDL ngày 22/08 từ mat_code_xref_FINAL.csv.
   Trong tệp đó chúng có ĐÚNG MỘT cờ: in_three_way_xref='Y'; name_kho,
   name_ketoan, name_reconcile đều rỗng; không tồn kho, không giá trị, không
   kho_list. Tức tệp nền KHÔNG BAO GIỜ CÓ tên cho chúng — phải đi tìm chỗ khác.
   (name_reconcile không phải cột tên: nó chứa 'EXACT'. Đã kiểm.)

CÁCH QUÉT — mọi tệp, mọi sheet, mọi ô:
   .xlsx/.xlsm  openpyxl read_only
   .xls         xlrd 2.0.2  (xlrd 2.x bỏ xlsx nhưng vẫn đọc xls — đúng thứ cần)
   .csv/.tsv/.txt/.json  đọc thẳng bằng regex

KHỚP MÃ: chuẩn hoá về một dạng rồi mới so — hoa hết, bỏ mọi khoảng trắng,
gạch nối → dấu chấm, Đ/đ → D, và đệm đuôi số về 3 chữ số. Một mã đích sinh ra
nhiều biến thể; ô nào chuẩn hoá ra trùng là bắt.

LẤY TÊN: trong CÙNG một dòng với ô mã, chọn ô chữ gần nhất về bên phải mà
KHÔNG phải mã, KHÔNG phải số, KHÔNG phải đơn vị tính. Ghi lại cả tệp/sheet/dòng
để anh Hưng lật lại được. Một mã có thể ra nhiều ứng viên tên từ nhiều tệp —
script KHÔNG tự chọn, để bước sau chấm.

CHỈ ĐỌC vault. Chỉ ghi vào thư mục nháp.

Chạy:  python3 backend/scripts/vet_ten_1836_20260825.py [--luong 10] [--gioi-han N]
"""
import collections
import csv
import io
import json
import os
import re
import sys
import time
import unicodedata
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

VAULT = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/IBSHI')
NHAP = Path('/private/tmp/claude-501/-Users-trinhhuuhung-Desktop-IBSHI-01-IBSHI-TH--NG-M-I-'
            'IBSHI-TH--NG-M-I-C-NG-NGH--V-T-T-/3059b6f9-01f2-4498-af6a-ef5e267ff3d3/scratchpad')
DS_MA = NHAP / 'ma_vo_danh_1836.txt'
KET_QUA = NHAP / 'vet_ten_ket_qua.jsonl'

LUONG = int(sys.argv[sys.argv.index('--luong') + 1]) if '--luong' in sys.argv else 10
GIOI_HAN = int(sys.argv[sys.argv.index('--gioi-han') + 1]) if '--gioi-han' in sys.argv else 0

DUOI_BANG = {'.xlsx', '.xlsm'}
DUOI_XLS = {'.xls'}
DUOI_CHU = {'.csv', '.tsv', '.txt', '.json'}

# Ô trông như mã thì không lấy làm tên.
LA_MA = re.compile(r'^[A-Z]{1,8}[.\-][A-Z0-9]', re.I)
# Đơn vị tính hay đứng cạnh mã — không phải tên.
DON_VI = {'cai', 'chiec', 'bo', 'kg', 'm', 'm2', 'm3', 'md', 'tam', 'cay', 'cuon',
          'hop', 'thung', 'lit', 'kg/m', 'pcs', 'set', 'ea', 'roll', 'sheet', 'tan',
          'con', 'doi', 'goi', 'ong', 'binh', 'can', 'bao', 'vien', 'qua', 'to'}


def bo_dau(s):
    """Bỏ dấu tiếng Việt. đ/Đ (U+0111/U+0110) KHÔNG có dạng phân rã NFD nên
    encode('ascii','ignore') sẽ XOÁ MẤT nó — phải thay tay TRƯỚC khi lọc."""
    s = unicodedata.normalize('NFC', str(s))
    for a, b in (('đ', 'd'), ('Đ', 'D'), ('\u00f0', 'd'), ('\u00d0', 'D')):
        s = s.replace(a, b)          # U+00F0/U+00D0 = ETH, bản mojibake của đ/Đ
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn')


def chuan_ma(s):
    """Chuẩn hoá một chuỗi về dạng so mã. Trả '' nếu không giống mã."""
    t = bo_dau(s).upper()
    t = re.sub(r'\s+', '', t).replace('-', '.').replace('_', '.')
    t = re.sub(r'\.+', '.', t).strip('.')
    if not (3 <= len(t) <= 40) or '.' not in t:
        return ''
    if not re.match(r'^[A-Z0-9.*/]+$', t):
        return ''
    return t


def bien_the(ma):
    """Sinh mọi dạng chuẩn hoá mà một mã đích có thể xuất hiện."""
    g = chuan_ma(ma)
    ra = {g}
    p = g.split('.')
    if len(p) >= 3 and p[-1].isdigit():          # .01 ↔ .001 ↔ .1
        for n in (1, 2, 3):
            q = list(p); q[-1] = p[-1].lstrip('0').zfill(n) or '0'
            ra.add('.'.join(q))
    if len(p) >= 2:                               # chữ O ↔ số 0 trong đoạn cụm
        q = list(p); q[1] = re.sub(r'(?<=[A-Z])O(?=\d)', '0', q[1]); ra.add('.'.join(q))
        q = list(p); q[1] = re.sub(r'(?<=[A-Z])0(?=\d)', 'O', q[1]); ra.add('.'.join(q))
    return {x for x in ra if x}


TU_KHONG_PHAI_TEN = {
    'exact', 'active matched', 'active_matched', 'legacy_reference_only',
    'historical_pre_2026', 'de-xuat', 'de xuat', 'null', 'none', 'nan', 'n/a',
    'y', 'n', 'co', 'khong', 'x', 'tong', 'total', 'cong', 'stt', 'tt',
}


def la_ten(v, tien_to=None):
    """Ô này có dùng làm tên vật tư được không?

    tien_to = đoạn đầu của mã bắt được ở cùng dòng. Bảng nào cũng có cột prefix
    nằm ngay cạnh cột mã, nên nếu không loại thì 'BAH' thành tên của BAH.AMUA.001.
    """
    if not isinstance(v, str):
        return False
    t = v.strip()
    g = bo_dau(t).lower().strip('. ')
    if g in TU_KHONG_PHAI_TEN:
        return False
    if tien_to and g == bo_dau(tien_to).lower():
        return False
    # Chuỗi ngắn TOÀN HOA, không dấu cách, không dấu tiếng Việt → mã/cờ, không phải tên.
    if len(t) <= 8 and t == t.upper() and not re.search(r'[\s]', t) and t == bo_dau(t):
        return False
    if len(t) < 3 or len(t) > 200:
        return False
    if not re.search(r'[A-Za-zÀ-ỹ]', t):
        return False
    if LA_MA.match(t) and not re.search(r'\s', t):
        return False
    if bo_dau(t).lower().strip('. ') in DON_VI:
        return False
    if re.fullmatch(r'[\d\s.,/%+\-x×*()]+', t):
        return False
    return True


def quet_dong(cells, dich, nguon, sheet, so_dong, ra):
    """cells = list ô đã đổi sang chuỗi. Bắt mã, lấy tên cùng dòng."""
    khoa = [chuan_ma(c) if c else '' for c in cells]
    for i, k in enumerate(khoa):
        if not k or k not in dich:
            continue
        ten, cot_ten = None, None
        for j in list(range(i + 1, len(cells))) + list(range(i - 1, -1, -1)):
            if la_ten(cells[j], k.split('.')[0]) and not khoa[j] in dich:
                ten, cot_ten = cells[j].strip(), j
                break
        ra.append({'ma_goc': dich[k], 'ma_thay': cells[i].strip(), 'ten': ten,
                   'tep': nguon, 'sheet': sheet, 'dong': so_dong,
                   'cot_ma': i, 'cot_ten': cot_ten})


def mot_tep(args):
    duong_dan, dich = args
    p = Path(duong_dan)
    ra = []
    try:
        e = p.suffix.lower()
        if e in DUOI_BANG:
            import openpyxl
            wb = openpyxl.load_workbook(p, data_only=True, read_only=True)
            try:
                for ws in wb.worksheets:
                    for n, row in enumerate(ws.iter_rows(values_only=True), 1):
                        cells = ['' if c is None else str(c) for c in row]
                        if any(cells):
                            quet_dong(cells, dich, str(p), ws.title, n, ra)
            finally:
                wb.close()
        elif e in DUOI_XLS:
            import xlrd
            wb = xlrd.open_workbook(str(p), on_demand=True)
            for ws in wb.sheets():
                for n in range(ws.nrows):
                    cells = [('' if c.value is None else
                              (str(int(c.value)) if isinstance(c.value, float)
                               and c.value == int(c.value) else str(c.value)))
                             for c in ws.row(n)]
                    quet_dong(cells, dich, str(p), ws.name, n + 1, ra)
        elif e in DUOI_CHU:
            txt = p.read_text(encoding='utf-8', errors='replace')
            dau = '\t' if e == '.tsv' else (',' if e == '.csv' else None)
            if dau:
                for n, row in enumerate(csv.reader(io.StringIO(txt), delimiter=dau), 1):
                    quet_dong(row, dich, str(p), '', n, ra)
            else:
                for n, d in enumerate(txt.split('\n'), 1):
                    if len(d) < 4000:
                        quet_dong(re.split(r'[\t|;",\[\]{}]', d), dich, str(p), '', n, ra)
        return (str(p), ra, None)
    except Exception as ex:                                        # noqa: BLE001
        return (str(p), ra, f'{type(ex).__name__}: {str(ex)[:90]}')


def main():
    ma_dich = [d.strip() for d in DS_MA.read_text(encoding='utf-8').split('\n') if d.strip()]
    dich = {}
    for m in ma_dich:
        for b in bien_the(m):
            dich.setdefault(b, m)
    print(f'Mã cần tìm tên : {len(ma_dich):,} · {len(dich):,} biến thể chuẩn hoá')

    tep = []
    for r, _d, fs in os.walk(VAULT, followlinks=False):
        for f in fs:
            if f.startswith('~$') or f.startswith('.'):
                continue
            p = Path(r) / f
            if p.suffix.lower() in DUOI_BANG | DUOI_XLS | DUOI_CHU:
                tep.append(str(p))
    tep.sort()
    if GIOI_HAN:
        tep = tep[:GIOI_HAN]
    print(f'Tệp phải mở    : {len(tep):,} · {LUONG} luồng\n')

    t0 = time.time()
    xong = loi = 0
    thay = collections.defaultdict(list)
    lech = collections.Counter()
    with open(KET_QUA, 'w', encoding='utf-8') as g, \
         ProcessPoolExecutor(max_workers=LUONG) as ex:
        fu = [ex.submit(mot_tep, (t, dich)) for t in tep]
        for f in as_completed(fu):
            _p, ra, err = f.result()
            xong += 1
            if err:
                loi += 1
                lech[err.split(':')[0]] += 1
            for d in ra:
                g.write(json.dumps(d, ensure_ascii=False) + '\n')
                if d['ten']:
                    thay[d['ma_goc']].append(d['ten'])
            if xong % 500 == 0:
                q = time.time() - t0
                print(f'   … {xong:,}/{len(tep):,} tệp · {len(thay):,} mã có tên · '
                      f'{q/60:.1f} phút · còn ~{q/xong*(len(tep)-xong)/60:.0f} phút', flush=True)

    print(f'\n   ✓ {xong:,} tệp · {(time.time()-t0)/60:.1f} phút · {loi:,} tệp lỗi')
    if lech:
        for k, v in lech.most_common(6):
            print(f'        {k:28} {v:5,} tệp')
    print(f'\n   TÌM RA TÊN : {len(thay):,}/{len(ma_dich):,} mã '
          f'({100*len(thay)/len(ma_dich):.1f}%)')
    print(f'   VẪN TRỐNG  : {len(ma_dich)-len(thay):,} mã  → phải vào sổ ngoại lệ')
    print(f'\n   chi tiết: {KET_QUA}')
    for m in list(thay)[:8]:
        c = collections.Counter(thay[m]).most_common(2)
        print(f'      {m:20} → {c[0][0][:54]}  ({c[0][1]} lần)')


if __name__ == '__main__':
    main()
