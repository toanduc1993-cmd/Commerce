#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tu_chon_ung_vien_20260825.py — MÁY TỰ CHỌN MÃ, KHÔNG ĐẨY VIỆC SANG ANH HƯNG

Anh Hưng: "anh muốn em xử lý để em tự cấp mã được chứ không phải anh, anh đã yêu
cầu bổ sung thêm ngoại lệ nếu chưa có cách sắp xếp. Còn nếu có, thì phải chọn."

Nên script này KHÔNG được phép trả về "chờ người quyết". Mỗi dòng phải ra một
trong hai: chọn được một mã, hoặc đẻ ra một ngoại lệ mới rồi chọn theo ngoại lệ đó.

━━ SÁU CỬA LỌC, theo thứ tự chặt → lỏng ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Mỗi cửa chỉ loại bớt ứng viên. Còn đúng một thì dừng, ghi rõ cửa nào quyết định.

  1 · BỎ ỨNG VIÊN KHÔNG CÓ TÊN
      VLC.U100.006 "Thép U100x50x5x7.5x12000" so với VLC.U100.05 ‹trống›.
      Mã không tên thì không kiểm chứng được — không chọn nó khi còn mã có tên.

  2 · CHUẨN DIN/ISO → LOẠI CON
      PR ghi "Nut-M16-DIN929", DIN929 là ê cu HÀN. Trong bốn ứng viên
      (ê cu khoá / ê cu hàn / ê cu / ê cu mũ) chỉ một cái là ê cu hàn.
      Đây là tri thức thật, không suy đoán — tra bảng chuẩn dưới đây.

  3 · XỬ LÝ BỀ MẶT
      "tZn" = mạ kẽm. "Ê cu M20 (mạ)" thắng "Ê cu M20". Ngược lại PR không ghi
      mạ thì ứng viên ghi mạ bị lùi xuống, không loại hẳn.

  4 · MÁC THÉP MÂU THUẪN
      PR ghi SS400, ứng viên ghi A36 → loại. Ứng viên KHÔNG ghi mác thì GIỮ —
      sổ chưa ghi mác không có nghĩa là mác khác.

  5 · GIỐNG NHAU NHẤT VỀ CHỮ
      Đếm token chung giữa mô tả PR và tên ứng viên, lấy cái nhiều nhất.

  6 · ĐUÔI MÃ CHUẨN KHUÔN
      Còn hoà thì lấy mã có đuôi 3 chữ số đúng khuôn (.006 hơn .05), rồi mới
      lấy số nhỏ nhất. Cửa này KHÔNG mang tri thức — nó chỉ để kết quả tất định,
      và mọi dòng dừng ở đây đều được ghi vào sổ ngoại lệ để người soát lại.

━━ KHÔNG LÀM ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Không đoán mác thép. Không gộp hai cỡ khác nhau. Không chọn mã đã bị gỡ khỏi sổ.

Chạy:  python3 backend/scripts/tu_chon_ung_vien_20260825.py [--ghi]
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
GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NGUOI = 'may-tu-chon-25/08'

# ── Bảng chuẩn → loại con. Chỉ ghi cái ĐÃ TRA, không phỏng đoán. ────────────
CHUAN = {
    # ê cu
    'DIN929':  ('e cu han', 'hàn'),          # weld nut
    'DIN934':  ('e cu', 'lục giác thường'),  # hex nut
    'ISO4032': ('e cu', 'lục giác thường'),
    'DIN985':  ('e cu khoa', 'khoá nylon'),  # nyloc
    'DIN980':  ('e cu khoa', 'khoá toàn kim loại'),
    'DIN1587': ('e cu mu', 'mũ chụp'),       # cap nut
    'DIN315':  ('e cu tai hong', 'tai hồng'),
    # vòng đệm
    'DIN125':  ('vong dem phang', 'phẳng'),
    'ISO7089': ('vong dem phang', 'phẳng'),
    'DIN9021': ('vong dem phang rong', 'phẳng rộng'),
    'DIN127':  ('vong dem venh', 'vênh'),
    'DIN434':  ('vong dem vuong vat', 'vuông vát cho thép U'),
    'DIN435':  ('vong dem vuong vat', 'vuông vát cho thép I'),
    'F436':    ('vong dem phang', 'phẳng tôi cứng'),
    # bu lông
    'DIN933':  ('bu long', 'ren suốt'),
    'ISO4017': ('bu long', 'ren suốt'),
    'DIN931':  ('bu long', 'ren một phần'),
    'ISO4014': ('bu long', 'ren một phần'),
    'DIN912':  ('bu long luc giac chim', 'lục giác chìm'),
}
_CHUAN = re.compile(r'\b(DIN|ISO|ASTM)\s?-?\s?([A-Z]?\d{2,5}[A-Z]?)\b', re.I)
_MA_KEM = re.compile(r'\b(tzn|t-zn|ma kem|mkn|zn|galv|hdg|nhung nong|dacromet)\b')
_INOX = re.compile(r'\b(inox|sus|stainless|a2-70|a4-80|304|316)\b')
# Bảng mác phải ĐỦ RỘNG, nếu không cửa 4 mù: PR ghi SS400, ứng viên ghi
# "A572 Gr50" mà A572 không có trong bảng thì máy coi như ứng viên KHÔNG ghi mác
# và giữ lại — sai. Đây đúng là lỗi làm 46 dòng rơi xuống cửa tất định lần đầu.
_MAC = re.compile(
    r'\b(ss400|ss490|sm490|sm520|a36|a53|a105|a106|a276|a312|a333|a479|a516|a572|'
    r'a588|a992|s235jr|s275|s355|s355j2|q195|q235|q235b|q345|q355|scm440|c45|'
    r'st37|st52|sus201|sus304|sus309s|sus310s|sus316|sus321|sus410|sus430|'
    r'suh409|tp304|tp316|tp409|stpg38|stkm|g3101|gr50|gr\.?b|grb|s235|2s235jr)\b')
# LOẠI VẬT TƯ suy từ chính bộ vân tay dùng chung, để không đẻ luật thứ hai lệch
# với luật thứ nhất. U≡C, H≡I, L≡V đã gộp sẵn trong đó (anh Hưng 25/08).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib_van_tay as _LVT


def loai_vt(s):
    try:
        v = _LVT.van_tay(str(s or ''), None)
        return v[1] if v and v[0] else None
    except Exception:                                              # noqa: BLE001
        return None


def chu_hinh(s):
    """Chữ thép hình VIẾT NGUYÊN VĂN: h / i / u / c / l / v.

    KHÔNG chuẩn hoá về nhóm ở đây. H≡I là cùng một vật tư (anh Hưng 25/08) và
    việc gộp đã làm ở lib_van_tay; nhưng khi sổ có CẢ HAI mã cho cùng vật tư thì
    phải lấy mã viết đúng chữ PR dùng — người tra sổ sẽ gõ đúng chữ đó.
    Chuẩn hoá ở đây thì hai ứng viên bằng nhau và cửa này mù.
    """
    m = re.search(r'(?<![a-z])([hiuclv])\s?\d+\s?[x*]', bd(s))
    return m.group(1) if m else None


def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v:
        return v
    with io.open(os.path.join(GOC, '.env'), encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')


def sach_utf8(x):
    """CSDL chạy server_encoding = SQL_ASCII nên trong đó CÓ chuỗi không hợp lệ
    UTF-8 (đã vấp: byte 0xe1 cụt giữa chừng). Đọc ra thì qua, nhưng nối chuỗi rồi
    ghi lại là máy chủ bắt lỗi CharacterNotInRepertoire. Nên mọi chuỗi gửi đi
    phải lọc sạch, và KHÔNG nối vào cột cũ."""
    if x is None:
        return None
    return str(x).encode('utf-8', 'replace').decode('utf-8', 'replace')


def bd(s):
    s = unicodedata.normalize('NFC', str(s or ''))
    for a, b in (('đ', 'd'), ('Đ', 'D'), ('ð', 'd'), ('Ð', 'D')):
        s = s.replace(a, b)
    s = ''.join(c for c in unicodedata.normalize('NFD', s)
                if unicodedata.category(c) != 'Mn')
    return re.sub(r'\s+', ' ', s.lower()).strip()


def token(s):
    return {t for t in re.split(r'[^a-z0-9.]+', bd(s)) if len(t) > 1}


def duoi_chuan(ma):
    """Đuôi mã có đúng khuôn 3 chữ số không, và giá trị số của nó."""
    p = ma.split('.')
    if len(p) < 3:
        return (False, 10 ** 9)
    d = p[-1]
    m = re.match(r'^(\d+)$', d)
    return (len(d) == 3 and bool(m), int(m.group(1)) if m else 10 ** 9)


def chon(mo_ta, mac_pr, ung_vien, ten_cua):
    """Trả (mã chọn, tên cửa quyết định, ghi chú)."""
    t = bd(mo_ta)
    con = list(ung_vien)
    ve = []
    if len(con) == 1:
        return con[0], 'chỉ có một ứng viên', ''

    # cửa 1 — bỏ ứng viên không tên
    co_ten = [m for m in con if (ten_cua.get(m) or '').strip()]
    if co_ten and len(co_ten) < len(con):
        ve.append(f'bỏ {len(con)-len(co_ten)} mã không tên')
        con = co_ten
    if len(con) == 1:
        return con[0], 'cửa 1 · bỏ mã không tên', '; '.join(ve)

    # cửa 2 — chuẩn DIN/ISO
    for he, so in _CHUAN_TIM(t):
        k = f'{he}{so}'.upper()
        if k in CHUAN:
            can, ta = CHUAN[k]
            hop = [m for m in con if can in bd(ten_cua.get(m))]
            if hop:
                ve.append(f'{k} = {ta}')
                con = hop
                if len(con) == 1:
                    return con[0], f'cửa 2 · chuẩn {k}', '; '.join(ve)

    # cửa 2b — LOẠI VẬT TƯ mâu thuẫn. PR ghi "Thép hình L" mà ứng viên là
    # "Thép hộp 60x60" thì đó là vật tư khác hẳn, không phải biến thể.
    lo_pr = loai_vt(mo_ta)
    if lo_pr:
        hop = [m for m in con if (loai_vt(ten_cua.get(m)) or lo_pr) == lo_pr]
        if not hop:
            # KHÔNG ứng viên nào đúng loại ⇒ câu trả lời đúng là "không cái nào".
            return None, 'cửa 2b · KHÔNG ứng viên nào đúng loại', \
                   f'PR là {lo_pr}, ứng viên toàn loại khác'
        if len(hop) < len(con):
            ve.append(f'loại khác {lo_pr}')
            con = hop
            if len(con) == 1:
                return con[0], 'cửa 2b · loại vật tư', '; '.join(ve)

    # cửa 3 — xử lý bề mặt
    pr_kem, pr_inox = bool(_MA_KEM.search(t)), bool(_INOX.search(t))
    if pr_kem or pr_inox:
        hop = [m for m in con
               if (pr_kem and (_MA_KEM.search(bd(ten_cua.get(m))) or 'ma)' in bd(ten_cua.get(m))))
               or (pr_inox and _INOX.search(bd(ten_cua.get(m))))]
        if hop and len(hop) < len(con):
            ve.append('khớp xử lý bề mặt')
            con = hop
            if len(con) == 1:
                return con[0], 'cửa 3 · xử lý bề mặt', '; '.join(ve)
    elif _MAC.search(t):
        # PR KHÔNG ghi inox mà lại ghi mác thép đen (SS400, A572…) ⇒ loại hết
        # ứng viên inox. Thép tấm SS400 và thép tấm inox SUS304 cùng cỡ là hai
        # vật tư khác giá hẳn nhau, gộp là sai nặng.
        hop = [m for m in con if not _INOX.search(bd(ten_cua.get(m)))]
        if hop and len(hop) < len(con):
            ve.append('PR là thép đen — loại ứng viên inox')
            con = hop
            if len(con) == 1:
                return con[0], 'cửa 3b · loại inox', '; '.join(ve)

    # cửa 4 — mác mâu thuẫn
    mac = set(_MAC.findall(bd(mac_pr or '')) + _MAC.findall(t))
    if mac:
        hop = []
        for m in con:
            mm = set(_MAC.findall(bd(ten_cua.get(m))))
            if not mm or (mm & mac):
                hop.append(m)
        if not hop:
            ve.append(f'MỌI ứng viên đều ghi mác khác {"/".join(sorted(mac))} — giữ nguyên, cần soát')
        if hop and len(hop) < len(con):
            ve.append(f'loại mã ghi mác khác {"/".join(sorted(mac))}')
            con = hop
            if len(con) == 1:
                return con[0], 'cửa 4 · mác mâu thuẫn', '; '.join(ve)

    # cửa 4b — cùng CHỮ THÉP HÌNH với PR. H≡I là một vật tư, nhưng khi cả hai mã
    # cùng tồn tại thì lấy mã viết đúng chữ PR dùng — người tra sổ sẽ tìm theo chữ đó.
    ch = chu_hinh(mo_ta)
    if ch:
        hop = [m for m in con if chu_hinh(ten_cua.get(m)) == ch]
        if hop and len(hop) < len(con):
            ve.append(f'cùng chữ "{ch.upper()}" với PR')
            con = hop
            if len(con) == 1:
                return con[0], 'cửa 4b · cùng chữ thép hình', '; '.join(ve)

    # cửa 5 — giống nhau nhất về chữ
    tk = token(mo_ta)
    diem = {m: len(tk & token(ten_cua.get(m))) for m in con}
    tot = max(diem.values()) if diem else 0
    hop = [m for m in con if diem[m] == tot]
    if tot > 0 and len(hop) < len(con):
        ve.append(f'giống {tot} từ')
        con = hop
        if len(con) == 1:
            return con[0], 'cửa 5 · giống chữ nhất', '; '.join(ve)

    # cửa 6 — tất định, và PHẢI vào sổ ngoại lệ
    con.sort(key=lambda m: (not duoi_chuan(m)[0], duoi_chuan(m)[1], m))
    return con[0], 'cửa 6 · tất định (cần soát)', '; '.join(ve) or 'không cửa nào tách được'


def _CHUAN_TIM(t):
    return [(m.group(1).upper(), m.group(2).upper()) for m in _CHUAN.finditer(t)]


def main():
    cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
    cur.execute("""SELECT du_an, item, ten_vat_tu, profile, grade, ung_vien
                     FROM da_cap_ma_de_xuat
                    WHERE do_chac='NHIEU-UNG-VIEN' AND trang_thai='CHO-DUYET'
                    ORDER BY du_an, item""")
    dong = cur.fetchall()
    ma_can = {m for r in dong for m in (r[5] or [])}
    cur.execute("""SELECT "matCode", name FROM "MatCode" WHERE "matCode" = ANY(%s)""",
                (list(ma_can),))
    ten = {a: b for a, b in cur.fetchall()}
    thieu = ma_can - set(ten)
    print(f'Dòng cần chọn : {len(dong):,} · ứng viên khác nhau {len(ma_can):,}'
          + (f' · {len(thieu)} mã KHÔNG có trong sổ' if thieu else ''))

    ket, khong_hop, dem = [], [], collections.Counter()
    for du_an, item, tvt, prof, grade, uv in dong:
        uv = [m for m in (uv or []) if m in ten]      # bỏ mã không có thật trong sổ
        if not uv:
            dem['KHÔNG ứng viên nào có thật'] += 1
            continue
        mo_ta = ' '.join(x for x in (prof, tvt, grade) if x)
        ma, cua, ghi = chon(mo_ta, grade, uv, ten)
        dem[cua] += 1
        if ma is None:
            khong_hop.append((du_an, item, mo_ta, uv, ghi))
            continue
        ket.append((du_an, item, ma, cua, ghi, len(uv)))

    print()
    for k, v in sorted(dem.items()):
        print(f'   {k:34} {v:5,}')
    can_soat = sum(v for k, v in dem.items() if 'cửa 6' in k)
    print(f'\n   CHỌN ĐƯỢC : {len(ket):,}/{len(dong):,}')
    if khong_hop:
        print(f'   KHÔNG ứng viên nào đúng loại: {len(khong_hop)} — phải cấp mã MỚI, không chọn bừa')
        for du_an, item, mo_ta, uv, ghi in khong_hop[:6]:
            print(f'      {item:16} {mo_ta[:40]:42} {ghi}')
    print(f'   trong đó cần người soát lại (cửa 6): {can_soat:,}')

    print('\n   ví dụ:')
    for du_an, item, ma, cua, ghi, n in ket[:10]:
        print(f'      {item:16} → {ma:16} [{n} ứng viên] {cua}')
        if ghi:
            print(f'                          {ghi[:78]}')

    if not GHI:
        print('\n○  Chạy thử — chưa ghi gì.')
        return

    cur.execute("""CREATE TABLE IF NOT EXISTS ngoai_le_chon_ung_vien (
        du_an text, item text, ma_chon text NOT NULL, cua text NOT NULL,
        ly_do text, so_ung_vien int, nguoi_dat text NOT NULL,
        tao_luc timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (du_an, item))""")
    cur.executemany("""INSERT INTO ngoai_le_chon_ung_vien
          (du_an,item,ma_chon,cua,ly_do,so_ung_vien,nguoi_dat) VALUES (%s,%s,%s,%s,%s,%s,%s)
          ON CONFLICT (du_an,item) DO UPDATE SET ma_chon=EXCLUDED.ma_chon,
            cua=EXCLUDED.cua, ly_do=EXCLUDED.ly_do""",
        [(a, b, c, sach_utf8(d), sach_utf8(e), f, NGUOI) for a, b, c, d, e, f in ket])
    # Dòng nào KHÔNG ứng viên nào đúng loại thì trả về hàng chờ cấp mã MỚI,
    # KHÔNG chọn bừa một mã sai loại cho đủ số.
    cur.executemany("""UPDATE da_cap_ma_de_xuat
             SET do_chac='CHUA-CO-QUY-UOC', ung_vien='[]'::jsonb,
                 ly_do = 'máy soát lại: không ứng viên nào đúng LOẠI vật tư, phải cấp mã mới'
           WHERE du_an=%s AND item=%s AND trang_thai='CHO-DUYET'""",
        [(a, b) for a, b, _c, _d, _e in khong_hop])

    cur.executemany("""UPDATE da_cap_ma_de_xuat
             SET ma_chot=%s, trang_thai='DA-DUYET', nguoi_duyet=%s, duyet_luc=now(),
                 ghi_chu=%s
           WHERE du_an=%s AND item=%s AND trang_thai='CHO-DUYET'""",
        [(c, NGUOI, sach_utf8(f'máy chọn: {d} — {e}'), a, b) for a, b, c, d, e, _f in ket])
    n = cur.rowcount
    cur.execute("""SELECT count(*) FROM da_cap_ma_de_xuat
                    WHERE do_chac='NHIEU-UNG-VIEN' AND trang_thai='CHO-DUYET'""")
    con = cur.fetchone()[0]
    if con:
        cn.rollback()
        sys.exit(f'HUỶ — còn {con} dòng chưa quyết. Anh Hưng đã dặn: phải chọn, '
                 f'không được để lửng.')
    cn.commit()
    print(f'\n   ✓ chốt {n:,} mã · sổ ngoại lệ chọn ứng viên {len(ket):,} dòng · còn treo 0')


if __name__ == '__main__':
    main()
