#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tach_hop_dong_notebooklm_20260825.py — TÁCH HỢP ĐỒNG 090 + 095 CHO NOTEBOOKLM

Anh Hưng: "kiểm tra và tách toàn bộ hợp đồng 090 và 095 ra riêng để anh cho
notebookLM chạy dữ liệu... sau này còn làm cơ sở chủ động xây dựng hợp đồng mới
với các điều khoản thương mại chủ động từ IBSHI và có lợi cho IBSHI."

BA ĐIỀU QUYẾT ĐỊNH CÁCH LÀM
  1. KHỬ TRÙNG BẰNG NỘI DUNG, KHÔNG BẰNG TÊN. Đo được: 900 bản vật lý chỉ là
     237 nội dung khác nhau. Nạp thô thì NotebookLM đọc mỗi hợp đồng ~3,8 lần
     rồi tưởng là mấy vụ khác nhau.
  2. QUÉT CẢ VAULT, KHÔNG CHỈ mua-hang. Đo được: 3.092 đường dẫn mang mã dự án
     thì chỉ 1.424 nằm trong mua-hang; 64-77 hợp đồng CHỈ tồn tại ở
     00-RAW/MUA-HANG/tu-synology và 01-XU-LY/mua-hang/notebooklm-batches.
     Gom hẹp là mất đúng ngần ấy tiền lệ đàm phán.
  3. KHÔNG ĐẶT VÀO KHO MÃ NGUỒN. Kho github.com/toanduc1993-cmd/Commerce là kho
     CÔNG KHAI. Hợp đồng có giá, có điều khoản, có tên hai bên — ra ngoài repo.

ĐÍCH: ~/Desktop/HOP-DONG-NOTEBOOKLM/{090, 095, CHUNG-090-095}/
      kèm 00-DANH-MUC.tsv liệt kê đủ nguồn gốc từng tệp.

CHỈ ĐỌC vault. Chỉ GHI vào thư mục đích.

Chạy:  python3 backend/scripts/tach_hop_dong_notebooklm_20260825.py [--ghi]
"""
import collections
import hashlib
import os
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

GHI = '--ghi' in sys.argv
VAULT = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/IBSHI')
DICH = Path.home() / 'Desktop' / 'HOP-DONG-NOTEBOOKLM'

MA_DA = re.compile(r'(25-BRA-I-?090|25-VPI-I-?095|I-?090|I-?095|BRA090|VPI095)', re.I)
LA_HD = re.compile(
    r'(hd|hđ)[a-z]*[-_ ]|hop ?dong|hợp ?đồng|phu ?luc|phụ ?lục'
    r'|don ?dat|đơn ?đặt|\bpo[-_ ]|sales ?order|contract', re.I)
# .lnk là shortcut Windows — rỗng ruột. .json là dữ liệu chỉ mục, không phải hợp đồng.
BO_DUOI = {'.lnk', '.json', '.ini', '.db'}


def nfc(s):
    return unicodedata.normalize('NFC', str(s))


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def du_an_cua(paths):
    t = ' '.join(nfc(p) for p in paths)
    co90 = bool(re.search(r'BRA-?I-?090|I-?090|BRA090', t, re.I))
    co95 = bool(re.search(r'VPI-?I-?095|I-?095|VPI095', t, re.I))
    return 'CHUNG-090-095' if co90 and co95 else ('090' if co90 else ('095' if co95 else 'KHONG-RO'))


def loai_cua(ten):
    t = nfc(ten).lower()
    if re.search(r'phu ?luc|phụ ?lục', t):            return 'phu-luc'
    if re.search(r'nguyen ?tac|nguyên ?tắc|hdnt', t): return 'hd-nguyen-tac'
    if re.search(r'don ?dat|đơn ?đặt|\bpo[-_ ]|sales ?order', t): return 'don-dat-hang'
    return 'hop-dong'


def doc_duoc(p):
    """(số trang, số ký tự). pdftotext là công cụ CÓ THẬT trên máy này — đã kiểm."""
    if p.suffix.lower() != '.pdf':
        return None, None
    try:
        r = subprocess.run(['pdfinfo', str(p)], capture_output=True, text=True, timeout=60)
        m = re.search(r'^Pages:\s+(\d+)', r.stdout, re.M)
        trang = int(m.group(1)) if m else None
    except Exception:
        trang = None
    try:
        r = subprocess.run(['pdftotext', '-q', str(p), '-'],
                           capture_output=True, text=True, timeout=180)
        chu = len(re.sub(r'\s', '', r.stdout))
    except Exception:
        chu = None
    return trang, chu


def main():
    print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để chép thật')
    print(f'   Quét : {VAULT}')
    print(f'   Đích : {DICH}\n')

    # ── 1. Gom mọi đường dẫn mang mã dự án ─────────────────────────────────
    paths = []
    for r, _ds, fs in os.walk(VAULT, followlinks=False):
        for f in fs:
            p = Path(r) / f
            if MA_DA.search(nfc(p)):
                paths.append(p)
    print(f'   đường dẫn mang mã 090/095 : {len(paths):,}')

    # ── 2. Khử trùng bằng NỘI DUNG ─────────────────────────────────────────
    nhom = collections.defaultdict(list)
    for p in paths:
        try:
            nhom[sha256(p)].append(p)
        except OSError as e:
            print(f'   ! không đọc được: {p} — {e}')
    print(f'   nội dung duy nhất          : {len(nhom):,} '
          f'(bản dư {len(paths) - len(nhom):,})')

    # ── 3. Lọc nhóm hợp đồng ───────────────────────────────────────────────
    hd = {}
    for s, ps in nhom.items():
        if ps[0].suffix.lower() in BO_DUOI:
            continue
        if any(LA_HD.search(nfc(p.name)) for p in ps):
            hd[s] = sorted(ps, key=lambda x: (len(str(x)), str(x)))
    print(f'   là hợp đồng                : {len(hd):,}')

    # ── 4. Dựng danh mục ───────────────────────────────────────────────────
    dong, dem_ten, thong_ke = [], collections.Counter(), collections.Counter()
    for s, ps in sorted(hd.items(), key=lambda kv: nfc(kv[1][0].name).lower()):
        goc = ps[0]
        da = du_an_cua(ps)
        loai = loai_cua(goc.name)
        # Tên đích: bỏ tiền tố chia lô "02_" và đuôi " 2" mà các bản sao hay mang.
        ten = re.sub(r'^\d{2}_', '', nfc(goc.name))
        ten = re.sub(r'\s+2(\.[a-z]+)$', r'\1', ten)
        ten = re.sub(r'\s*\(\d+\)(\.[a-z]+)$', r'\1', ten)
        dem_ten[ten] += 1
        if dem_ten[ten] > 1:                       # hai nội dung khác nhau, trùng tên
            g, e = os.path.splitext(ten)
            ten = f'{g}__b{dem_ten[ten]}{e}'
        trang, chu = doc_duoc(goc)
        doc = ('ẢNH SCAN' if chu == 0 else
               'có chữ' if (chu or 0) >= 500 else
               'chữ lèo tèo' if chu else 'không đo được')
        thong_ke[f'{da}|{loai}'] += 1
        thong_ke[f'doc:{doc}'] += 1
        dong.append({
            'du_an': da, 'loai': loai, 'ten_dich': ten, 'so_trang': trang or '',
            'so_ky_tu': chu if chu is not None else '', 'doc_duoc': doc,
            'so_ban_sao': len(ps), 'kich_thuoc': goc.stat().st_size,
            'sha256': s[:16], 'nguon': str(goc.relative_to(VAULT.parent)),
            'cac_ban_khac': ' | '.join(str(x.relative_to(VAULT.parent)) for x in ps[1:5]),
        })

    print(f'\n   theo dự án × loại:')
    for k, n in sorted(thong_ke.items()):
        if not k.startswith('doc:'):
            print(f'      {k:26} {n:4}')
    print(f'   khả năng đọc:')
    for k, n in sorted(thong_ke.items()):
        if k.startswith('doc:'):
            print(f'      {k[4:]:26} {n:4}')
    tong_trang = sum(d['so_trang'] for d in dong if isinstance(d['so_trang'], int))
    tong_mb = sum(d['kich_thuoc'] for d in dong) / 1e6
    print(f'\n   TỔNG: {len(dong)} tệp · {tong_trang:,} trang · {tong_mb:,.0f} MB')

    if not GHI:
        print('\n○  Chạy thử — chưa chép gì.')
        return

    # ── 5. Chép ────────────────────────────────────────────────────────────
    for d in ('090', '095', 'CHUNG-090-095', 'KHONG-RO'):
        (DICH / d).mkdir(parents=True, exist_ok=True)
    n = 0
    for d in dong:
        src = VAULT.parent / d['nguon']
        dst = DICH / d['du_an'] / d['ten_dich']
        if dst.exists() and dst.stat().st_size == d['kich_thuoc']:
            continue
        shutil.copy2(src, dst)
        n += 1

    dm = DICH / '00-DANH-MUC.tsv'
    cot = ['du_an', 'loai', 'ten_dich', 'so_trang', 'so_ky_tu', 'doc_duoc',
           'so_ban_sao', 'kich_thuoc', 'sha256', 'nguon', 'cac_ban_khac']
    with open(dm, 'w', encoding='utf-8') as f:
        f.write('\t'.join(cot) + '\n')
        for d in dong:
            f.write('\t'.join(str(d[c]).replace('\t', ' ') for c in cot) + '\n')

    print(f'\n   ✓ chép {n} tệp mới · danh mục: {dm}')


if __name__ == '__main__':
    main()
