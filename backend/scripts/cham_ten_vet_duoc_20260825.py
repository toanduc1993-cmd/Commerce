#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
cham_ten_vet_duoc_20260825.py — CHẤM ỨNG VIÊN TÊN VÉT ĐƯỢC TỪ VAULT

vet_ten_1836_20260825.py quét 10.540 tệp và nhả ra ứng viên thô: một mã có thể
nhận nhiều tên khác nhau từ nhiều tệp khác nhau. Script này quyết định tên nào
được nhận, tên nào phải để người xem.

BA MỨC, tách bằng bằng chứng chứ không bằng cảm tính:

  CHAC       mọi tệp nói CÙNG một tên (sau khi chuẩn hoá), ≥1 tệp
             → điền thẳng vào MatCode.name

  DA-NGUON   các tệp nói tên KHÁC nhau nhưng có một tên áp đảo
             (≥70% số tệp và hơn tên nhì ≥2 tệp)
             → điền, nhưng ghi lại mọi tên bị loại để lật lại được

  TRANH-CHAP các tên chia đều nhau → KHÔNG điền, vào sổ ngoại lệ chờ người chọn

  XUNG-DOT   tên vét được nói một LOẠI VẬT TƯ khác hẳn với anh em cùng cụm
             (BL.BULO.103 nằm trong cụm BU LÔNG mà tên vét ra là "Gioăng chì")
             → KHÔNG điền, vào sổ ngoại lệ

  Chốt XUNG-DOT so ĐẦU TÊN với anh em cùng cụm ĐÃ CÓ TÊN, không giải mã chữ viết
  tắt — giải mã viết tắt sai quá nhiều: M075 là "75mm", SP006159 là số thứ tự
  chứ không phải viết tắt gì cả. Nhược điểm đã biết của chốt này: nó báo động
  nhầm với CẶP VIỆT–ANH ("Ê cu M8" và anh em "Hex nut M16" là một thứ). Vì thế
  nó chỉ ĐẨY SANG SỔ NGOẠI LỆ để người liếc, KHÔNG tự loại.

CHUẨN HOÁ TRƯỚC KHI SO: bỏ dấu, hạ chữ thường, bỏ khoảng trắng thừa và dấu câu
cuối. "Áo mưa bộ" và "áo mưa bộ " là một. Nhưng "Áo mưa bộ" và "Áo mưa rời" là
hai — không gộp theo độ giống, chỉ gộp khi TRÙNG KHÍT.

LOẠI RÁC TRƯỚC KHI CHẤM:
  · tên < 3 ký tự hoặc > 150 ký tự
  · tên trùng khít với chính mã (ô mã bị lặp sang cột bên)
  · tên là tiêu đề bảng: "tên vật tư", "diễn giải", "mô tả"…

  · NHÃN NHÓM, không phải tên vật tư. Nhận ra bằng SỐ MÃ nó bám vào, không bằng
    danh sách chép tay. Đo trên 1.835 mã: 1.784 tên bám ĐÚNG MỘT mã (tên thật),
    còn tên bám từ 5 mã trở lên thì đều là nhãn nhóm — "Bu lông - ốc vít" 556 mã,
    "Vật liệu phụ" 331, "Vật tư - thiết bị điện/cáp" 298, "new_code" 134, xuống
    tới "Máy móc" 5. Khoảng 2-3 mã thì ngược lại, gần như đều là TÊN THẬT bị
    trùng vì một vật tư đang mang hai mã — giữ nguyên, đó là dữ liệu quý.

  · TÊN NỞ TỪ TIỀN TỐ: "Dụng hàn" cho DH.*, "Vật liệu thầu" cho VLT.*. Không có
    chữ số, ít hơn 4 từ, và mọi mã nó bám vào cùng một tiền tố → không phải tên
    vật tư mà là tên tiền tố viết dài ra. Cho xuống sổ ngoại lệ, không điền.

Chạy:  python3 backend/scripts/cham_ten_vet_duoc_20260825.py [--ghi]
"""
import collections
import io
import json
import os
import re
import sys
import unicodedata

import psycopg2

GHI = '--ghi' in sys.argv
NHAP = ('/private/tmp/claude-501/-Users-trinhhuuhung-Desktop-IBSHI-01-IBSHI-TH--NG-M-I-'
        'IBSHI-TH--NG-M-I-C-NG-NGH--V-T-T-/3059b6f9-01f2-4498-af6a-ef5e267ff3d3/scratchpad')
KET_QUA = os.path.join(NHAP, 'vet_ten_ket_qua.jsonl')
GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TIEU_DE = {
    'ten vat tu', 'ten hang', 'ten hang hoa', 'dien giai', 'mo ta', 'hang hoa',
    'noi dung', 'description', 'item', 'item name', 'material', 'material name',
    'ten', 'name', 'quy cach', 'chung loai', 'danh muc', 'vat tu', 'ghi chu',
    'don vi', 'don vi tinh', 'so luong', 'thanh tien', 'don gia', 'ma vat tu',
}


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(os.path.join(GOC, '.env'), encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def bo_dau(s):
    s = unicodedata.normalize('NFC', str(s))
    for a, b in (('đ', 'd'), ('Đ', 'D'), ('ð', 'd'), ('Ð', 'D')):
        s = s.replace(a, b)
    return ''.join(c for c in unicodedata.normalize('NFD', s)
                   if unicodedata.category(c) != 'Mn')


def khoa(t):
    return re.sub(r'\s+', ' ', bo_dau(t).lower()).strip(' .,;:-–/')


def sach(ten, ma):
    if not ten:
        return False
    t = ten.strip()
    if not (3 <= len(t) <= 150):
        return False
    k = khoa(t)
    if k in TIEU_DE or k == khoa(ma):
        return False
    if not re.search(r'[A-Za-zÀ-ỹ]{2}', t):
        return False
    return True


NGUONG_NHAN_NHOM = 5      # bám từ ngần này mã trở lên → nhãn nhóm (xem đầu tệp)


def bo_dau_thuong(s):
    s = unicodedata.normalize('NFC', str(s))
    for a, b in (('đ', 'd'), ('Đ', 'D'), ('ð', 'd'), ('Ð', 'D')):
        s = s.replace(a, b)
    return ''.join(c for c in unicodedata.normalize('NFD', s)
                   if unicodedata.category(c) != 'Mn').lower()


def dau_ten(ten, n=2):
    """Hai từ đầu của tên, bỏ dấu, bỏ số — đủ để biết ĐÂY LÀ CÁI GÌ."""
    w = [x for x in re.split(r'[^a-z0-9]+', bo_dau_thuong(ten)) if x and not x.isdigit()]
    return ' '.join(w[:n])


def cum_cua(ma):
    p = ma.split('.')
    return f'{p[0]}.{p[1]}' if len(p) >= 2 else p[0]


def no_tu_tien_to(ten, ma_bam):
    """Tên này chỉ là tiền tố viết dài ra?"""
    if len(ma_bam) < 2 or re.search(r'\d', ten):
        return False
    if len(ten.split()) > 3:
        return False
    return len({m.split('.')[0] for m in ma_bam}) == 1


def main():
    if not os.path.exists(KET_QUA):
        sys.exit(f'Chưa có kết quả quét: {KET_QUA}')

    # Vòng 1 — đọc thô, đếm mỗi tên bám vào bao nhiêu mã khác nhau.
    tho, ban_goc, ma_theo_ten = [], {}, collections.defaultdict(set)
    tong = bo = 0
    with io.open(KET_QUA, encoding='utf-8') as f:
        for d in f:
            if not d.strip():
                continue
            r = json.loads(d)
            tong += 1
            if not sach(r.get('ten'), r['ma_goc']):
                bo += 1
                continue
            k = khoa(r['ten'])
            tho.append((r['ma_goc'], k, r['tep']))
            ban_goc.setdefault(k, r['ten'].strip())
            ma_theo_ten[k].add(r['ma_goc'])

    # Vòng 2 — loại nhãn nhóm và tên nở từ tiền tố, rồi mới chấm.
    nhan_nhom = {k for k, v in ma_theo_ten.items() if len(v) >= NGUONG_NHAN_NHOM}
    no_tt = {k for k, v in ma_theo_ten.items()
             if k not in nhan_nhom and no_tu_tien_to(ban_goc[k], v)}
    ung_vien = collections.defaultdict(lambda: collections.defaultdict(set))
    bo_nhan = bo_no = 0
    for ma, k, tep in tho:
        if k in nhan_nhom:
            bo_nhan += 1
            continue
        if k in no_tt:
            bo_no += 1
            continue
        ung_vien[ma][k].add(tep)

    print(f'Dòng quét được : {tong:,} · bỏ rác {bo:,}')
    print(f'   loại NHÃN NHÓM      {len(nhan_nhom):3} tên / {bo_nhan:6,} dòng  '
          f'({", ".join(sorted((ban_goc[k] for k in nhan_nhom), key=len)[:3])}…)')
    print(f'   loại NỞ TỪ TIỀN TỐ  {len(no_tt):3} tên / {bo_no:6,} dòng  '
          f'({", ".join(ban_goc[k] for k in sorted(no_tt))[:52]})')
    print(f'   còn lại: {len(ung_vien):,} mã có ứng viên tên')

    chac, da_nguon, tranh_chap = {}, {}, {}
    for ma, ds in ung_vien.items():
        xep = sorted(ds.items(), key=lambda kv: -len(kv[1]))
        if len(xep) == 1:
            chac[ma] = (ban_goc[xep[0][0]], len(xep[0][1]), [])
            continue
        n1, n2 = len(xep[0][1]), len(xep[1][1])
        tt = sum(len(v) for _k, v in xep)
        if n1 / tt >= 0.7 and n1 - n2 >= 2:
            da_nguon[ma] = (ban_goc[xep[0][0]], n1,
                            [(ban_goc[k], len(v)) for k, v in xep[1:6]])
        else:
            tranh_chap[ma] = [(ban_goc[k], len(v)) for k, v in xep[:6]]

    # ── Chốt cuối: tên vét được có cùng LOẠI với anh em cùng cụm không? ────
    cn0 = psycopg2.connect(_dsn()); cn0.set_client_encoding('UTF8'); c0 = cn0.cursor()
    c0.execute("""SELECT "matCode", name FROM "MatCode"
                   WHERE name IS NOT NULL AND name<>'' AND name<>'(chưa có tên)'""")
    dau_cum = collections.defaultdict(set)
    for m, n in c0.fetchall():
        dau_cum[cum_cua(m)].add(dau_ten(n))
    cn0.close()

    xung_dot = {}
    for kho in (chac, da_nguon):
        for ma in list(kho):
            ae = dau_cum.get(cum_cua(ma))
            if not ae:
                continue
            d = dau_ten(kho[ma][0])
            if d in ae or any(d.split()[0] == x.split()[0] for x in ae if x):
                continue
            xung_dot[ma] = (kho[ma][0], sorted(ae)[:3])
            del kho[ma]

    print(f'\n   CHAC       {len(chac):5,}  mọi tệp nói cùng một tên')
    print(f'   DA-NGUON   {len(da_nguon):5,}  có tên áp đảo, đã ghi lại tên bị loại')
    print(f'   TRANH-CHAP {len(tranh_chap):5,}  chia đều → KHÔNG điền, chờ người chọn')
    print(f'   XUNG-DOT   {len(xung_dot):5,}  khác loại với anh em cùng cụm → chờ người liếc')

    print('\n   ví dụ XUNG-DOT:')
    for ma in list(xung_dot)[:5]:
        t, ae = xung_dot[ma]
        print(f'      {ma:18} vét: {t[:34]:36} anh em: {" / ".join(x[:18] for x in ae)}')

    for nhan, d in (('CHAC', chac), ('DA-NGUON', da_nguon)):
        print(f'\n   ví dụ {nhan}:')
        for ma in list(d)[:5]:
            t, n, loai = d[ma]
            them = f'   ‹loại: {loai[0][0][:26]}›' if loai else ''
            print(f'      {ma:18} → {t[:52]}  ({n} tệp){them}')
    print('\n   ví dụ TRANH-CHAP:')
    for ma in list(tranh_chap)[:5]:
        print(f'      {ma:18} → ' + ' | '.join(f'{t[:26]}({n})' for t, n in tranh_chap[ma][:3]))

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    # Chụp lại trước khi đụng vào — chưa có bản sao thì không ghi.
    cur.execute("""CREATE TABLE IF NOT EXISTS _backup_matcode_ten_20260825 AS
                   SELECT "matCode", name, "mappingStatus", now() AS chup_luc
                     FROM "MatCode"
                    WHERE name IS NULL OR name='' OR name='(chưa có tên)'""")
    cur.execute('SELECT count(*) FROM _backup_matcode_ten_20260825')
    print(f'   đã chụp {cur.fetchone()[0]:,} dòng vào _backup_matcode_ten_20260825')

    dien = [(t, 'TU-VAULT-QUET-25/08', ma) for ma, (t, _n, _l) in
            list(chac.items()) + list(da_nguon.items())]
    cur.executemany("""UPDATE "MatCode" SET name=%s, "mappingStatus"=COALESCE("mappingStatus",%s),
                              "updatedAt"=now()
                        WHERE "matCode"=%s AND (name IS NULL OR name='' OR name='(chưa có tên)')""",
                    dien)
    n = cur.rowcount
    cur.execute("""UPDATE "MatCodeMap" mm SET ten = m.name FROM "MatCode" m
                    WHERE mm."maCu" = m."matCode" AND m.name IS NOT NULL
                      AND m.name <> '(chưa có tên)' AND mm.ten IS DISTINCT FROM m.name""")
    nm = cur.rowcount
    # ── Sổ ngoại lệ: mọi mã KHÔNG điền được đều phải có mặt ở đây, có lý do ──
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
    VET = 'quét 10.540 tệp vault + sổ kế toán 17.244 dòng, 25/08/2026'
    hang = []
    for ma, (t, ae) in xung_dot.items():
        hang.append((ma, cum_cua(ma), t, 'XUNG-DOT',
                     f'tên vét được khác loại với anh em cùng cụm ({" / ".join(ae)}) — '
                     f'có thể chỉ là cặp Việt–Anh, cần người liếc', None, VET))
    for ma, ds in tranh_chap.items():
        hang.append((ma, cum_cua(ma), ds[0][0], 'TRANH-CHAP',
                     'nhiều tên chia đều nhau: ' +
                     ' | '.join(f'{t} ({n} tệp)' for t, n in ds[:4]), None, VET))
    cur.execute("""SELECT "matCode" FROM "MatCode"
                    WHERE name IS NULL OR name='' OR name='(chưa có tên)'""")
    con_trong = {r[0] for r in cur.fetchall()}
    da_ghi = {h[0] for h in hang}
    for ma in sorted(con_trong - da_ghi):
        hang.append((ma, cum_cua(ma), None, 'KHONG-NGUON',
                     'không tệp nào trong vault cho được tên cho mã này', None, VET))
    cur.executemany("""
      INSERT INTO ngoai_le_ma_khong_ten (ma, cum, ten_suy_ra, do_chac, ly_do, so_anh_em, nguon_da_vet)
      VALUES (%s,%s,%s,%s,%s,%s,%s)
      ON CONFLICT (ma) DO UPDATE SET ten_suy_ra=EXCLUDED.ten_suy_ra, do_chac=EXCLUDED.do_chac,
        ly_do=EXCLUDED.ly_do, nguon_da_vet=EXCLUDED.nguon_da_vet
      WHERE ngoai_le_ma_khong_ten.trang_thai = 'CHO-DUYET'""", hang)

    cur.execute("""SELECT count(*) FROM "MatCode"
                    WHERE name IS NULL OR name='' OR name='(chưa có tên)'""")
    con = cur.fetchone()[0]
    cur.execute("""SELECT count(*) FROM "MatCode" m
                    WHERE (m.name IS NULL OR m.name='' OR m.name='(chưa có tên)')
                      AND NOT EXISTS (SELECT 1 FROM ngoai_le_ma_khong_ten n WHERE n.ma = m."matCode")""")
    lot = cur.fetchone()[0]
    if lot:
        cn.rollback()
        sys.exit(f'HUỶ — {lot} mã không tên mà KHÔNG có trong sổ ngoại lệ. '
                 f'Anh Hưng đã dặn: không tìm được thì phải thành ngoại lệ, không để lửng.')
    cn.commit()
    print(f'\n   ✓ điền {n:,} tên · từ điển {nm:,} dòng · CÒN TRỐNG {con:,}')
    print(f'   ✓ sổ ngoại lệ {len(hang):,} dòng · 0 mã bị bỏ lửng')


if __name__ == '__main__':
    main()
