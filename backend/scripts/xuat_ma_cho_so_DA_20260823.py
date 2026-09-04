# -*- coding: utf-8 -*-
"""Xuất mã đã duyệt thành dòng dán vào sổ cấp mã DA.          23/08/2026

Sổ `SO-CAP-MA-VAT-TU-DA.tsv` nằm trong vault, là sổ CHỈ-GHI-THÊM và phần mềm
KHÔNG được ghi ngược vào vault. Script này chỉ SINH RA các dòng đúng khuôn sổ,
xuất ra tệp trong kho mã; DA mở sổ và dán vào cuối.

Chạy: python3 scripts/xuat_ma_cho_so_DA_20260823.py [--du-an 095]
"""
import io, os, sys, csv, datetime, psycopg2

MA_DA = sys.argv[sys.argv.index('--du-an')+1] if '--du-an' in sys.argv else '095'

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
    with io.open(env, encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
cur.execute("""SELECT item, ten_vat_tu, profile, grade, ma_chot, cum, duyet_luc, nguoi_duyet
               FROM da_cap_ma_de_xuat
               WHERE du_an = %s AND trang_thai = 'DA-DUYET' AND ma_chot IS NOT NULL
               ORDER BY ma_chot""", (MA_DA,))
rows = cur.fetchall()

if not rows:
    print(f'Chưa có mã nào được duyệt cho dự án {MA_DA} — chưa có gì để xuất.')
    sys.exit(0)

# Số thứ tự nối tiếp sổ hiện có, để DA dán vào là liền mạch.
V = '/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
SO = f'{V}/IBSHI/01-XU-LY/mua-hang/so-cap-ma/SO-CAP-MA-VAT-TU-DA.tsv'
stt_ke = 1
try:
    with io.open(SO, encoding='utf-8-sig') as f:
        cu = [d for d in f if not d.startswith('#') and d.strip()]
    stt = [int(d.split('\t')[0]) for d in cu[1:] if d.split('\t')[0].strip().isdigit()]
    if stt: stt_ke = max(stt) + 1
except OSError:
    print(f'⚠ Không đọc được sổ hiện có, đánh số từ 1: {SO}')

ra = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..',
                  'docs', f'tra-ve-DA-20260823', f'ma-cap-moi-{MA_DA}-dan-vao-so-DA.tsv')
os.makedirs(os.path.dirname(ra), exist_ok=True)
hom_nay = datetime.date.today().isoformat()

with io.open(ra, 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, delimiter='\t', lineterminator='\n')
    w.writerow(['stt', 'ngay', 'ma_moi', 'ten_chuan', 'prefix', 'cum',
                'can_cu', 'ma_gan_nhat_hien_co', 'nguoi_tao', 'trang_thai'])
    for i, (item, ten, prof, grade, ma, cum, luc, nguoi) in enumerate(rows):
        pre = ma.split('.')[0]
        cum_ngan = ma.split('.')[1]
        can_cu = f'{MA_DA} · PR REV40 · {item} · {prof or ""} {grade or ""}'.strip()
        w.writerow([stt_ke + i, hom_nay, ma, ten, pre, cum_ngan, can_cu, '',
                    nguoi or 'ERP', 'DE-XUAT'])

print(f'Đã xuất {len(rows)} dòng, đánh số tiếp từ {stt_ke}')
print(f'  → {os.path.normpath(ra)}')
print('\nDA mở sổ SO-CAP-MA-VAT-TU-DA.tsv và DÁN VÀO CUỐI (sổ chỉ-ghi-thêm).')
print('Phần mềm KHÔNG tự ghi vào vault.')
cn.close()
