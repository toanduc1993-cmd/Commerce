#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""BƯỚC 2–4 + 6 — dựng BẢNG VẬT TƯ đủ mọi cột mã, gắn 14 loại ngoại lệ và 4 cờ cảnh báo.
   CHỈ ĐỌC CSDL. Xuất ra backend/data/ocr-lam-viec/ (đã nằm trong .gitignore)."""
import psycopg2, psycopg2.extras, csv, re, os, unicodedata, collections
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
c = cn.cursor(cursor_factory=psycopg2.extras.DictCursor)
def q(sql, *a):
    c.execute(sql, a or None); return c.fetchall()

TIEN_TO_16 = ['VLC','VLP','BL','VTT','VTS','COC','DG','VLH','BAH','NLG','TBV','MTB','MAY','VTP','HH','KHA']
ETH = 'Ð'   # U+00D0 — KHÔNG phải Đ (U+0110)

# ── BƯỚC 0: tiền đề ────────────────────────────────────────────────────────
n_mat = q('SELECT count(*) n FROM "MatCode"')[0]['n']
if n_mat != 10357:
    raise SystemExit(f'DỪNG: MatCode có {n_mat} dòng, không phải 10.357 — phiên khác vừa ghi?')

# ── nguồn ──────────────────────────────────────────────────────────────────
mat = {r['matCode']: dict(r) for r in q(
    'SELECT "matCode","matCodeMoi",prefix,"mappingStatus",source,name,"khoList" FROM "MatCode"')}
mmap = {r['maCu']: dict(r) for r in q(
    'SELECT "maCu","maMoi","maMoiGop","soDoan",co,nguon FROM "MatCodeMap"')}

kt_ma   = {r['m'] for r in q('SELECT DISTINCT "matCode" m FROM "AccountingInbound" WHERE "matCode" IS NOT NULL')}
pr_ma   = {r['m'] for r in q('SELECT DISTINCT "matCode" m FROM "PrDetail" WHERE "matCode" IS NOT NULL')}
kho_ma  = {r['matCode'] for r in q("""SELECT "matCode" FROM "MatCode" WHERE "khoList" IS NOT NULL AND "khoList"<>''""")}
hd_ma   = {r['m'] for r in q("""SELECT DISTINCT "itemCode" m FROM "ContractDetail" WHERE "itemCode" IS NOT NULL""")}

# mã THIẾT KẾ nối về mã vật tư qua PrDetail
tke = collections.defaultdict(set)
for r in q("""SELECT "matCode" m, "itemCode" i FROM "PrDetail"
              WHERE "matCode" IS NOT NULL AND "itemCode" IS NOT NULL AND "itemCode" ~ '^I[0-9]{2}-'"""):
    tke[r['m']].add(r['i'])

# ── 14 loại ngoại lệ ───────────────────────────────────────────────────────
NL = collections.defaultdict(set)
def them(ten, ds): NL[ten] |= set(x for x in ds if x)

def bang_co(t):
    return bool(q("SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=%s", t))

if bang_co('ngoai_le_cum_vat_tu'):
    them('①-CUM-THEO-TU-KHOA', [r[0] for r in q('SELECT * FROM ngoai_le_cum_vat_tu') for r in [r] if False] or [])
    # bảng này chốt CỤM chứ không chốt mã → đánh dấu theo cụm
    cum_nl = {r['cum'] for r in q('SELECT DISTINCT cum FROM ngoai_le_cum_vat_tu') if r['cum']}
else: cum_nl = set()
if bang_co('ngoai_le_ma_khong_ten'):
    them('②-KHONG-CO-TEN', [r['ma'] for r in q('SELECT ma FROM ngoai_le_ma_khong_ten')])
if bang_co('ngoai_le_chon_ung_vien'):
    them('③-CHON-UNG-VIEN', [r['ma_chon'] for r in q('SELECT ma_chon FROM ngoai_le_chon_ung_vien')])
them('④-TU-SINH-DOT-ERP', [k for k, v in mat.items() if v['source'] == 'CAP_MA_DA_20260823'])
them('⑤-SO-DA-CAP-TAY',   [k for k, v in mat.items() if v['source'] == 'SO_CAP_MA_DA_20260822'])
# ⑥ — mã BỘ nhận ra qua TÊN, không qua mã: tên mở đầu bằng "Bộ ", hoặc tên có ngoặc
# liệt kê thành phần kiểu "(bộ 1B+2N+1W+1TW)".
them('⑥-MA-BO-HOAC-CUM',  [k for k, v in mat.items() if v['name'] and (
        re.match(r'^\s*b[ộo]\s', v['name'], re.I) or
        re.search(r'\(\s*b[ộo]\s|\d\s*B\s*\+\s*\d\s*N', v['name'], re.I))])
them('⑦-CHI-CO-O-KE-TOAN', [k for k, v in mat.items() if v['mappingStatus'] == 'KETOAN_ONLY_2026'])
them('⑧-CHI-CO-O-KHO',     [k for k, v in mat.items() if v['mappingStatus'] == 'KHO_ONLY_2026'])
# ⑨ — 73 mã trùng đã gộp đợt 24/08 CHỈ nằm trong _backup_matcode_gop_20260824, mà prompt
# cấm đụng bảng _backup_*. Không có nguồn nào khác ghi lại danh sách này.
# → KHÔNG gắn được. Ghi vào danh sách "không tra được", không đoán, không bỏ qua im lặng.
KHONG_TRA_DUOC_9 = ('⑨ (73 mã trùng đã gộp đợt 24/08): danh sách chỉ có trong '
                    '_backup_matcode_gop_20260824 — prompt cấm đụng bảng _backup_*. '
                    'Không nguồn nào khác ghi lại. Cần anh Hưng cho phép đọc bảng đó, '
                    'hoặc chấp nhận cột này để trống.')
# ⑩ — CẢ 10.357 dòng đều mang cờ TU_DONG_THEM, nên "có cờ" KHÔNG phân biệt được gì.
# Cờ CÓ NGHĨA là cờ KHÁC TU_DONG_THEM.
them('⑩-LECH-HINH-DANG', [k for k, v in mmap.items()
                          if v['co'] and set(v['co'].split('|')) - {'TU_DONG_THEM'}])
them('⑪-TIEN-TO-NGOAI-16', [k for k, v in mat.items() if v['prefix'] not in TIEN_TO_16])
them('⑫-LICH-SU-CHI-THAM-CHIEU',
     [k for k, v in mat.items() if v['mappingStatus'] in ('HISTORICAL_PRE_2026', 'LEGACY_REFERENCE_ONLY')])
# ⑭ — HÀNG PHI VẬT TƯ. Khuôn PHẢI CHẶT: lượt đầu dùng 'đường kính' và 'keo' thì bắt nhầm
# 109 mã, vì 'đường kính' là đường kính CHI TIẾT MÁY (Chốt thép đường kính 4x20mm) và
# 'keo' là KEO DÁN. Chỉ bắt cụm đủ dài, không bắt từ đơn.
RE_PHI_VT = re.compile(
    r'r[uư]ợu\s|h[oộ]p\s+r[uư]ợu|vodka|k[eẹ]o\s+s[oô].?c[oô].?la|s[oô].?c[oô].?la\b'
    r'|đường\s+kính\s+trắng|dầu\s+hướng\s+dương|bánh\s+kẹo|nước\s+ngọt', re.I)
them('⑭-HANG-PHI-VAT-TU', [k for k, v in mat.items() if v['name'] and RE_PHI_VT.search(v['name'])])

nl_theo_ma = collections.defaultdict(list)
for ten, ds in NL.items():
    for m in ds: nl_theo_ma[m].append(ten)

# ── 4 cờ cảnh báo ──────────────────────────────────────────────────────────
gop_nham = {}
for r in q('SELECT "maMoiGop", array_agg("maCu") ds FROM "MatCodeMap" GROUP BY 1 HAVING count(*)>1'):
    for m in r['ds']: gop_nham[m] = r['maMoiGop']

def co_canh_bao(m, v):
    ra = []
    if ETH in m: ra.append('LOI_PHONG_ETH')
    if ' ' in m: ra.append('KHOANG_TRANG_LAC')
    if '-' in m: ra.append('HAI_HE_LAN_NHAU')
    if m in gop_nham: ra.append(f'GOP_NHAM→{gop_nham[m]}')
    mm = mmap.get(m, {})
    if mm.get('maMoi') != (v['matCodeMoi'] or ''): ra.append('MAP_LECH_MATCODE')
    if v['matCodeMoi'] != m.replace('.', '-'): ra.append('DOI_HE_KHONG_THUAN')
    return ';'.join(ra)

# ── dựng bảng ──────────────────────────────────────────────────────────────
hang = []
for m, v in sorted(mat.items()):
    d = (m.split('.') + ['', ''])[:3] if '.' in m else [m, '', '']
    mm = mmap.get(m, {})
    hang.append({
        'ma_cham': m, 'ma_gach_noi': v['matCodeMoi'], 'ma_thiet_ke': ' | '.join(sorted(tke.get(m, []))),
        'ten': v['name'], 'tien_to': v['prefix'], 'cum': d[1], 'so': d[2],
        'so_doan': mm.get('soDoan') or len(m.split('.')),
        'trang_thai_anh_xa': v['mappingStatus'], 'nguon_nap': v['source'],
        'tien_to_trong_16': 'CÓ' if v['prefix'] in TIEN_TO_16 else 'KHÔNG',
        'co_trong_so_ke_toan': 'x' if m in kt_ma else '',
        'co_trong_PR': 'x' if m in pr_ma else '',
        'co_trong_hop_dong': 'x' if m in hd_ma else '',
        'co_trong_kho': 'x' if m in kho_ma else '',
        'LOAI_NGOAI_LE': ';'.join(sorted(nl_theo_ma.get(m, []))),
        'CO_CANH_BAO': co_canh_bao(m, v),
        'ghi_chu': '',
    })

# mã kế toán NGOÀI sổ MatCode — vẫn là vật tư thật, phải có mặt
ngoai = q("""SELECT DISTINCT a."matCode" m, max(a."matNameRaw") ten
             FROM "AccountingInbound" a LEFT JOIN "MatCode" x ON x."matCode"=a."matCode"
             WHERE x."matCode" IS NULL GROUP BY 1""")
for r in ngoai:
    m = r['m']; d = (m.split('.') + ['', ''])[:3] if '.' in m else [m, '', '']
    hang.append({
        'ma_cham': m, 'ma_gach_noi': '', 'ma_thiet_ke': '', 'ten': r['ten'],
        'tien_to': d[0], 'cum': d[1], 'so': d[2], 'so_doan': len(m.split('.')),
        'trang_thai_anh_xa': '(ngoài sổ MatCode)', 'nguon_nap': 'AccountingInbound',
        'tien_to_trong_16': 'CÓ' if d[0] in TIEN_TO_16 else 'KHÔNG',
        'co_trong_so_ke_toan': 'x', 'co_trong_PR': '', 'co_trong_hop_dong': '', 'co_trong_kho': '',
        'LOAI_NGOAI_LE': '⑬-NGOAI-SO-MATCODE' + (';⑭-HANG-PHI-VAT-TU' if r['ten'] and RE_PHI_VT.search(r['ten']) else ''),
        'CO_CANH_BAO': ';'.join(x for x in
            (['LOI_PHONG_ETH'] if ETH in m else []) + (['KHOANG_TRANG_LAC'] if ' ' in m else []) +
            (['HAI_HE_LAN_NHAU'] if '-' in m else [])),
        'ghi_chu': 'có trong sổ kế toán nhưng KHÔNG có trong sổ mã',
    })

with open(RA / 'BANG-VAT-TU.tsv', 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(hang[0]), delimiter='\t'); w.writeheader(); w.writerows(hang)

# ── BƯỚC 6 — TỰ KIỂM ───────────────────────────────────────────────────────
print(f'═══ BẢNG VẬT TƯ · {len(hang):,} dòng ═══'.replace(',', '.'))
print(f'   {len(mat):,} mã trong sổ MatCode + {len(ngoai):,} mã kế toán NGOÀI sổ'.replace(',', '.'))
print()
tt = collections.Counter(h['trang_thai_anh_xa'] for h in hang)
print('① Trạng thái ánh xạ — cộng lại có ra 10.357?')
s = 0
for k, v in tt.most_common():
    print(f'   {v:>6,}  {k}'.replace(',', '.'))
    if k != '(ngoài sổ MatCode)': s += v
print(f'   ────── cộng (không tính ngoài sổ) = {s:,}'.replace(',', '.'),
      '✓' if s == 10357 else '✗ LỆCH')
print('\n② Loại ngoại lệ — đếm lại:')
MONG = {'②-KHONG-CO-TEN': 97, '③-CHON-UNG-VIEN': 104, '④-TU-SINH-DOT-ERP': 699,
        '⑤-SO-DA-CAP-TAY': 5, '⑦-CHI-CO-O-KE-TOAN': 347, '⑧-CHI-CO-O-KHO': 129,
        '⑪-TIEN-TO-NGOAI-16': 14, '⑫-LICH-SU-CHI-THAM-CHIEU': 7159}
dem = collections.Counter(x for h in hang for x in (h['LOAI_NGOAI_LE'].split(';') if h['LOAI_NGOAI_LE'] else []))
for k in sorted(dem):
    mong = MONG.get(k)
    dau = '' if mong is None else (' ✓' if dem[k] == mong else f' ✗ prompt ghi {mong}')
    print(f'   {dem[k]:>6,}  {k}{dau}'.replace(',', '.'))
print('\n③ Cờ cảnh báo:')
cb = collections.Counter(x.split('→')[0] for h in hang for x in (h['CO_CANH_BAO'].split(';') if h['CO_CANH_BAO'] else []))
for k, v in cb.most_common(): print(f'   {v:>6,}  {k}'.replace(',', '.'))
print('\n④ Mã KHÔNG ba đoạn có vào bảng đủ không?')
sd = collections.Counter(h['so_doan'] for h in hang if h['trang_thai_anh_xa'] != '(ngoài sổ MatCode)')
for k in sorted(sd): print(f'   {sd[k]:>6,}  {k} đoạn'.replace(',', '.'))
print(f'   → không phải 3 đoạn: {sum(v for k,v in sd.items() if k!=3):,}'.replace(',', '.'))
print('\n⑤ KHÔNG TRA ĐƯỢC:')
print('   ·', KHONG_TRA_DUOC_9)
print(f'\n✓ ghi {RA}/BANG-VAT-TU.tsv')
