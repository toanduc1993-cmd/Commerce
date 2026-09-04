#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
suy_ten_tu_cum_20260825.py — SUY TÊN CHO MÃ VÔ DANH TỪ ANH EM CÙNG CỤM

Vét hết nguồn thật rồi vẫn còn mã trống. Trước khi tuyên bố "không có tên", còn
một đường nữa: MÃ TỰ NÓ MANG NGHĨA. BAH.AMUA.001 vô danh, nhưng nếu BAH.AMUA.002
tên là "Áo mưa" thì cụm AMUA = áo mưa — suy được.

NHƯNG KHÔNG ĐƯỢC CHÉP THẲNG TÊN ANH EM. Đo trên dữ liệu thật:

    BL.7089.010  = "Vòng đệm phẳng M10 ISO-7089"      đuôi 010 → M10   ✔ đuôi = CỠ
    VTS.CLTH.018 = "Cáp thép lõi đay 18mm 6x36"       đuôi 018 → 18mm  ✔ đuôi = CỠ
    COC.MKBT.002 = "Mũi khoan bê tông 18x210mm"       đuôi 002 → 18mm  ✘ đuôi = SỐ TT
    COC.MKBT.019 = "Mũi khoan bê tông 18x260mm"       đuôi 019 → 18mm  ✘

Chép tên anh em cho BL.7089.016 ra "Vòng đệm phẳng M10" — SAI CỠ, mã đó là M16.
Nên phải KIỂM TỪNG CỤM xem đuôi số nghĩa là cỡ hay là số thứ tự:

  · lấy mọi mã CÓ TÊN trong cụm, so đuôi số với các số xuất hiện trong tên
  · ≥2 mã khớp và ≥70% số mã khớp   → cụm kiểu CỠ    → suy được tên + cỡ
  · ngược lại                        → cụm kiểu SỐ TT → chỉ suy được HỌ VẬT TƯ,
                                                        cỡ để trống, người điền

HỌ VẬT TƯ lấy bằng phần chung dài nhất của mọi tên anh em, cắt ở ranh giới từ.
Không có phần chung → không suy, để nguyên cho sổ ngoại lệ.

KHÔNG GHI VÀO name. Mọi tên suy ra đi vào bảng ngoại lệ chờ anh Hưng duyệt —
suy ra không phải là biết.

Chạy:  python3 backend/scripts/suy_ten_tu_cum_20260825.py [--ghi]
"""
import collections
import io
import os
import re
import sys
import unicodedata

import psycopg2

GHI = '--ghi' in sys.argv
GOC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(os.path.join(GOC, 'VẬT TƯ', 'backend', '.env'), encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def cum_cua(ma):
    p = ma.split('.')
    return f'{p[0]}.{p[1]}' if len(p) >= 2 else p[0]


def duoi_so(ma):
    """Đuôi mã về dạng số. '016'→16 · 'M16'→16 · 'D20'→20 · '20'→20. Không có→None."""
    p = ma.split('.')
    if len(p) < 3:
        return None
    m = re.search(r'(\d+(?:\.\d+)?)', p[-1])
    return float(m.group(1)) if m else None


def so_trong(ten):
    return {float(x) for x in re.findall(r'(\d+(?:[.,]\d+)?)', ten.replace(',', '.'))}


def ho_chung(tens):
    """Phần đầu chung của mọi tên, cắt ở ranh giới từ."""
    if not tens:
        return ''
    tu = [t.split() for t in tens]
    ra = []
    for i in range(min(len(x) for x in tu)):
        w = tu[0][i]
        if all(x[i].lower() == w.lower() for x in tu):
            ra.append(w)
        else:
            break
    h = ' '.join(ra).strip(' -–,/')
    # Họ phải còn ra nghĩa: ít nhất 1 từ ≥3 chữ cái, không phải chỉ con số.
    return h if re.search(r'[A-Za-zÀ-ỹ]{3}', h) else ''


def main():
    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute("""SELECT "matCode", name FROM "MatCode" """)
    tat_ca = cur.fetchall()
    trong = {m for m, n in tat_ca if not n or n == '(chưa có tên)'}
    co_ten = {m: n for m, n in tat_ca if n and n != '(chưa có tên)'}
    print(f'Sổ mã: {len(tat_ca):,} · có tên {len(co_ten):,} · trống {len(trong):,}\n')

    theo_cum = collections.defaultdict(list)
    for m, n in co_ten.items():
        theo_cum[cum_cua(m)].append((m, n))

    # ── Phân loại từng cụm: đuôi = CỠ hay SỐ THỨ TỰ ────────────────────────
    kieu, ho = {}, {}
    for c, ds in theo_cum.items():
        khop = tong = 0
        for m, n in ds:
            d = duoi_so(m)
            if d is None:
                continue
            tong += 1
            if d in so_trong(n):
                khop += 1
        kieu[c] = ('CO' if (tong >= 2 and khop >= 2 and khop / tong >= 0.7)
                   else ('SO-TT' if tong >= 2 else 'IT-MAU'))
        ho[c] = ho_chung([n for _m, n in ds])

    print('Kiểu cụm (tính trên cụm CÓ mã trống):')
    cum_can = {cum_cua(m) for m in trong}
    dem = collections.Counter(kieu.get(c, 'KHÔNG CÓ ANH EM') for c in cum_can)
    for k, v in dem.most_common():
        print(f'   {k:18} {v:5,} cụm')

    # ── Suy tên ────────────────────────────────────────────────────────────
    ra, ly_do_bo = [], collections.Counter()
    for m in sorted(trong):
        c = cum_cua(m)
        if c not in theo_cum:
            ly_do_bo['cụm không có mã nào có tên'] += 1
            continue
        h = ho.get(c) or ''
        if not h:
            ly_do_bo['anh em cùng cụm không có phần tên chung'] += 1
            continue
        k, d = kieu[c], duoi_so(m)
        if k == 'CO' and d is not None:
            cs = f'{d:g}'
            ten = f'{h} {cs}' if not re.search(rf'\b{re.escape(cs)}\b', h) else h
            chac, vi = 'SUY-CHAC', f'cụm {c} đuôi=cỡ (đã kiểm trên {len(theo_cum[c])} mã có tên)'
        else:
            ten, chac = h, 'SUY-THIEU-CO'
            vi = (f'cụm {c} đuôi=số thứ tự — chỉ suy được họ vật tư, CỠ PHẢI ĐIỀN TAY'
                  if k == 'SO-TT' else
                  f'cụm {c} chỉ có {len(theo_cum[c])} mã có tên, chưa đủ để kết luận đuôi là gì')
        ra.append((m, c, ten, chac, vi, len(theo_cum[c])))

    print(f'\nSuy được : {len(ra):,}/{len(trong):,}')
    for k, v in collections.Counter(x[3] for x in ra).most_common():
        print(f'   {k:16} {v:5,}')
    print('Không suy được:')
    for k, v in ly_do_bo.most_common():
        print(f'   {k:44} {v:5,}')

    print('\nVí dụ SUY-CHAC:')
    for x in [y for y in ra if y[3] == 'SUY-CHAC'][:6]:
        print(f'   {x[0]:18} → {x[2][:56]}')
    print('Ví dụ SUY-THIEU-CO (cỡ để trống, chờ người điền):')
    for x in [y for y in ra if y[3] == 'SUY-THIEU-CO'][:6]:
        print(f'   {x[0]:18} → {x[2][:56]}')

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cur.execute("""
      CREATE TABLE IF NOT EXISTS ngoai_le_ma_khong_ten (
        ma            text PRIMARY KEY,
        cum           text NOT NULL,
        ten_suy_ra    text,
        do_chac       text NOT NULL,
        ly_do         text NOT NULL,
        so_anh_em     int,
        nguon_da_vet  text,
        trang_thai    text NOT NULL DEFAULT 'CHO-DUYET',
        nguoi_duyet   text,
        duyet_luc     timestamptz,
        tao_luc       timestamptz NOT NULL DEFAULT now())""")
    cur.executemany("""
      INSERT INTO ngoai_le_ma_khong_ten (ma, cum, ten_suy_ra, do_chac, ly_do, so_anh_em, nguon_da_vet)
      VALUES (%s,%s,%s,%s,%s,%s,%s)
      ON CONFLICT (ma) DO UPDATE SET ten_suy_ra=EXCLUDED.ten_suy_ra, do_chac=EXCLUDED.do_chac,
        ly_do=EXCLUDED.ly_do, so_anh_em=EXCLUDED.so_anh_em
      WHERE ngoai_le_ma_khong_ten.trang_thai = 'CHO-DUYET'""",
      [(m, c, t, ch, v, n, 'quét 10.540 tệp vault 25/08 + sổ kế toán 17.244 dòng')
       for m, c, t, ch, v, n in ra])
    cn.commit()
    print(f'\n   ✓ ghi {len(ra):,} dòng vào ngoai_le_ma_khong_ten (chờ duyệt)')


if __name__ == '__main__':
    main()
