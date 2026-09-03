#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""BƯỚC 1 — kiểm kê MỌI cột mã trong CSDL. Quét information_schema, không dùng danh sách sẵn."""
import psycopg2, psycopg2.extras, csv, re, os, sys
from pathlib import Path

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
    with open(env, encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

RA = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8')   # SQL_ASCII → BẮT BUỘC
c = cn.cursor()

# Tên cột NGHI LÀ MÃ — bắt rộng rồi lọc bằng dữ liệu thật, không lọc bằng tên.
c.execute("""
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema='public'
  AND table_name NOT LIKE '\\_backup\\_%' AND table_name NOT LIKE '\\_bk\\_%'
  AND (column_name ~* 'code|^ma$|^ma[A-Z_]|_ma$|_ma_|matcode|sku|item|prefix|cum|doan|van_tay|mac$'
       OR data_type='text')
ORDER BY table_name, ordinal_position""")
ung = c.fetchall()

# ba hệ mã — nhận bằng HÌNH DẠNG dữ liệu thật
RE_CHAM   = re.compile(r'^[A-Z]{2,6}\.')                 # VLP.CTRU.001
RE_GACH   = re.compile(r'^[A-Z]{2,6}-[A-Z0-9]')          # VLP-CTRU-001
RE_TKE    = re.compile(r'^I\d{2}-')                      # I95-VTC04-005 · I90-A5A

def he_nao(mau):
    n = len(mau) or 1
    ch = sum(1 for x in mau if RE_CHAM.match(x or ''))
    ga = sum(1 for x in mau if RE_GACH.match(x or '') and not RE_TKE.match(x or ''))
    tk = sum(1 for x in mau if RE_TKE.match(x or ''))
    ra = []
    if ch / n > .5: ra.append('CHẤM (kế toán)')
    if ga / n > .5: ra.append('GẠCH NỐI (hệ thống)')
    if tk / n > .5: ra.append('THIẾT KẾ (kỹ thuật)')
    if not ra and (ch or ga or tk):
        ra.append(f'TRỘN: chấm {ch} · gạch {ga} · thiết kế {tk} / {n}')
    return ' + '.join(ra) if ra else ''

hang = []
for bang, cot, kieu in ung:
    try:
        c.execute(f'SELECT count(*), count("{cot}"), count(DISTINCT "{cot}") FROM "{bang}"')
        tong, kn, rieng = c.fetchone()
    except Exception:
        cn.rollback(); continue
    if tong == 0 and kn == 0:
        he, vi_du = '', []
    else:
        c.execute(f'SELECT DISTINCT "{cot}"::text FROM "{bang}" WHERE "{cot}" IS NOT NULL LIMIT 400')
        mau = [r[0] for r in c.fetchall()]
        he = he_nao(mau)
        vi_du = sorted(mau)[:5]
    # GIỮ cột nếu: mang mã thật · HOẶC tên nói rõ là mã · HOẶC RỖNG HOÀN TOÀN.
    # Vế thứ ba là bắt buộc: cột vừa rỗng vừa không khớp khuôn tên thì hai vế đầu đều
    # trượt, và nó biến mất khỏi bảng kiểm kê — đúng thứ cần lộ ra nhất.
    # Đã vấp thật: MatCodeMap.nghiTrungVoi (10.357 dòng, 0 giá trị) bị bỏ sót ở lượt đầu.
    ten_ma = re.search(r'code|matcode|^ma$|^ma[A-Z_]|_ma$|prefix|cum|doan|van_tay|mac$|sku'
                       r'|nghitrung|trungvoi|dexuat', cot, re.I)
    rong_hoan_toan = tong > 0 and kn == 0
    if not he and not ten_ma and not rong_hoan_toan: continue
    hang.append({
        'bảng': bang, 'cột': cot, 'kiểu': kieu,
        'số dòng': tong, 'khác NULL': kn, 'giá trị riêng': rieng,
        'phủ %': f'{100*kn//tong}%' if tong else '—',
        'hệ mã': he or ('— (không mang mã)' if kn else ''),
        'RỖNG HOÀN TOÀN': 'CÓ' if (tong > 0 and kn == 0) else '',
        'ví dụ': ' · '.join(str(x)[:22] for x in vi_du),
    })

with open(RA / 'KIEM-KE-COT-MA.tsv', 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(hang[0]), delimiter='\t'); w.writeheader(); w.writerows(hang)

print(f'═══ KIỂM KÊ CỘT MÃ — {len(hang)} cột trên {len({h["bảng"] for h in hang})} bảng ═══\n')
bg = None
for h in sorted(hang, key=lambda x: (-x['số dòng'], x['bảng'], x['cột'])):
    if h['bảng'] != bg:
        bg = h['bảng']; print(f'\n▸ {bg}  ({h["số dòng"]:,} dòng)'.replace(',', '.'))
    co = f"  {h['cột']:<24} {h['khác NULL']:>7,} khácNULL · {h['giá trị riêng']:>6,} riêng".replace(',', '.')
    print(co + (f"  [{h['hệ mã']}]" if h['hệ mã'] and not h['hệ mã'].startswith('—') else '')
          + ('  ⚠ RỖNG HOÀN TOÀN' if h['RỖNG HOÀN TOÀN'] else ''))
rong = [h for h in hang if h['RỖNG HOÀN TOÀN']]
print(f'\n⚠ {len(rong)} cột CÓ TÊN NHƯNG RỖNG HOÀN TOÀN:')
for h in rong: print(f"    {h['bảng']}.{h['cột']}  ({h['số dòng']:,} dòng, 0 giá trị)".replace(',', '.'))
print(f'\n✓ ghi {RA}/KIEM-KE-COT-MA.tsv')
