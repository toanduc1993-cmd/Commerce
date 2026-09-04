# -*- coding: utf-8 -*-
"""BƯỚC 2 — nạp dữ liệu nền dùng chung (04.DATA-CHUAN-SCMS).   22/08/2026

  2.1  SO-MA-NCC.tsv                      → "Vendor"    310
  2.2  NCC-THIEU-MST-KE-HOACH-BO-SUNG.tsv → cờ thieuMst   97
  2.3  mat_code_xref_FINAL.csv            → "MatCode"  9.653
  2.4  SO-CAP-MA-VAT-TU-DA.tsv            → "MatCode"  cờ DE-XUAT

LẶP LẠI ĐƯỢC (Bước 5): mọi lệnh ghi đều ON CONFLICT DO UPDATE theo khoá đã khoá
(Vendor.code · MatCode.matCode). Nạp lại cùng bộ KHÔNG nhân đôi dòng.

KHÁC script 18/08: bản đó loại 7.159 mã không có tên, chỉ nạp 2.494. Bước 2.3
lần này yêu cầu nạp ĐỦ 9.653 "phần còn lại nạp kèm trạng thái" — nên mã không
tên vẫn vào, mang tên đánh dấu '(chưa có tên)' và giữ nguyên mapping_status
để lọc được. Không bịa tên, không bỏ dòng.

Chạy: python3 nap_nen_20260822.py [--ghi]
"""
import csv, io, os, sys, psycopg2

GHI = '--ghi' in sys.argv
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_ma_vat_tu import dong_bo

V    = '/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
NEN  = f'{V}/IBSHI/mua-hang/04.DATA-CHUAN-SCMS'
SODA = f'{V}/IBSHI/01-XU-LY/mua-hang/so-cap-ma/SO-CAP-MA-VAT-TU-DA.tsv'
def _dsn():
    """Đọc DATABASE_URL từ backend/.env — KHÔNG chép mật khẩu vào mã nguồn
    (kho này công khai trên GitHub)."""
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
    with io.open(env, encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL trong môi trường hoặc backend/.env')

DSN = _dsn()

def chu(v):
    s = str(v or '').strip()
    return None if s in ('', 'nan', 'None') else s

def so(v):
    s = str(v or '').strip().replace(',', '')
    if s in ('', 'nan', 'None'): return None
    try: return float(s)
    except ValueError: return None

def co(v):
    return str(v or '').strip().upper() in ('Y', 'YES', 'TRUE', '1', 'X')

def doc_tsv(duong_dan):
    """Đọc TSV, bỏ dòng chú thích '#' TRƯỚC khi lấy dòng tiêu đề."""
    with io.open(duong_dan, encoding='utf-8-sig') as f:
        dong = [d for d in f if not d.startswith('#')]
    return list(csv.DictReader(dong, delimiter='\t'))

print('⚠  GHI THẬT\n' if GHI else '○  CHẠY THỬ — không ghi gì. Thêm --ghi để ghi thật.\n')
cn = psycopg2.connect(DSN); cn.set_client_encoding('UTF8'); cur = cn.cursor()
bao_cao, canh_bao = [], []

# ══ 2.1 · Sổ mã NCC ════════════════════════════════════════════════════════
r21 = doc_tsv(f'{NEN}/SO-MA-NCC.tsv')
ncc = []
for r in r21:
    ma = chu(r.get('ma'))
    if not ma: continue
    ncc.append((
        ma,
        chu(r.get('ten_phap_ly_chuan')) or chu(r.get('ten_goi')) or ma,
        chu(r.get('ten_goi')), chu(r.get('mst')), chu(r.get('ma_ke_toan')),
        chu(r.get('nhom')), chu(r.get('dia_chi')),
        'IMPORT' if not chu(r.get('mst')) else 'DOMESTIC',
        chu(r.get('trang_thai')) or 'DUYET',
    ))
print(f'2.1  sổ mã NCC          đọc {len(r21)} · dùng {len(ncc)}  (đích 310)')
if GHI:
    cur.executemany("""
      INSERT INTO "Vendor" (id, code, name, "shortName", "taxCode", "accountingCode",
                            "groupCode", address, "vendorType", notes, status, "updatedAt")
      VALUES (gen_random_uuid()::text, %s,%s,%s,%s,%s,%s,%s,%s,%s,'ACTIVE', now())
      ON CONFLICT (code) DO UPDATE SET
        name=EXCLUDED.name, "shortName"=EXCLUDED."shortName", "taxCode"=EXCLUDED."taxCode",
        "accountingCode"=EXCLUDED."accountingCode", "groupCode"=EXCLUDED."groupCode",
        address=EXCLUDED.address, "vendorType"=EXCLUDED."vendorType",
        notes=EXCLUDED.notes, "updatedAt"=now()
    """, ncc)
    cn.commit()

# ══ 2.2 · Cờ thiếu MST ═════════════════════════════════════════════════════
r22 = doc_tsv(f'{NEN}/NCC-THIEU-MST-KE-HOACH-BO-SUNG.tsv')
ma_thieu = [(chu(r.get('ma')),) for r in r22 if chu(r.get('ma'))]
print(f'2.2  cờ thiếu MST       đọc {len(r22)} · gắn cờ {len(ma_thieu)}  (đích 97)')
if GHI:
    cur.execute('UPDATE "Vendor" SET "thieuMst"=false')          # nạp lại được
    cur.executemany('UPDATE "Vendor" SET "thieuMst"=true WHERE code=%s', ma_thieu)
    cn.commit()

# ══ 2.3 · Danh mục vật tư ══════════════════════════════════════════════════
r23 = list(csv.DictReader(io.open(f'{NEN}/mat_code_xref_FINAL.csv', encoding='utf-8-sig')))
vt, thay, bo_trung = [], 0, 0
for r in r23:
    ma = chu(r.get('mat_code'))
    if not ma: continue
    ten = chu(r.get('name_kho')) or chu(r.get('name_ketoan'))
    if not ten:
        ten = '(chưa có tên)'; thay += 1
    vt.append((ma, chu(r.get('prefix')), ten, chu(r.get('name_ketoan')),
               chu(r.get('unit')) or chu(r.get('unit_ketoan')),
               chu(r.get('mapping_status')), co(r.get('in_kho_31_3_2026')),
               so(r.get('sl_ton_total')), so(r.get('gt_ton_vnd')),
               so(r.get('unit_price_avg')), chu(r.get('kho_list')), 'XREF_FINAL_20260822'))
print(f'2.3  danh mục vật tư    đọc {len(r23)} · dùng {len(vt)} '
      f'· {thay} mã không có tên → giữ lại, đánh dấu "(chưa có tên)"  (đích 9.653)')
if GHI:
    cur.executemany("""
      INSERT INTO "MatCode" ("matCode", prefix, name, "nameKetoan", uom, "mappingStatus",
                             "inKho", "onHandQty", "onHandValue", "unitPriceAvg", "khoList",
                             source, "updatedAt")
      VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
      ON CONFLICT ("matCode") DO UPDATE SET
        prefix=EXCLUDED.prefix, name=EXCLUDED.name, "nameKetoan"=EXCLUDED."nameKetoan",
        uom=EXCLUDED.uom, "mappingStatus"=EXCLUDED."mappingStatus", "inKho"=EXCLUDED."inKho",
        "onHandQty"=EXCLUDED."onHandQty", "onHandValue"=EXCLUDED."onHandValue",
        "unitPriceAvg"=EXCLUDED."unitPriceAvg", "khoList"=EXCLUDED."khoList",
        source=EXCLUDED.source, "updatedAt"=now()
    """, vt)
    cn.commit()

# ══ 2.4 · Sổ cấp mã DA ═════════════════════════════════════════════════════
r24 = doc_tsv(SODA)
de_xuat, khong_cap = [], []
for r in r24:
    ma, tt = chu(r.get('ma_moi')), chu(r.get('trang_thai'))
    if not ma: continue
    # Mã đã khoá có dạng <PREFIX>.<CỤM>.<SỐ>; dòng "(không cấp — dùng …)" không phải mã.
    if tt != 'DE-XUAT' or not ma.replace('.', '').replace('-', '').isalnum():
        khong_cap.append((ma, tt)); continue
    de_xuat.append((ma, chu(r.get('prefix')), chu(r.get('ten_chuan')) or ma,
                    'DE-XUAT', 'SO_CAP_MA_DA_20260822'))
print(f'2.4  sổ cấp mã DA       đọc {len(r24)} · DE-XUAT {len(de_xuat)} '
      f'· bỏ qua {len(khong_cap)} dòng không phải mã cấp mới')
for ma, tt in khong_cap:
    canh_bao.append(f'2.4 không nạp "{ma}" — trạng thái {tt}, không phải mã cấp mới')
if GHI:
    cur.executemany("""
      INSERT INTO "MatCode" ("matCode", prefix, name, "mappingStatus", source, "updatedAt")
      VALUES (%s,%s,%s,%s,%s, now())
      ON CONFLICT ("matCode") DO UPDATE SET
        name=EXCLUDED.name, "mappingStatus"=EXCLUDED."mappingStatus",
        source=EXCLUDED.source, "updatedAt"=now()
    """, de_xuat)
    cn.commit()

# ══ Đồng bộ mã hệ thống (gạch nối) — dựng lại "MatCodeMap" ════════════════
print('\n  Đồng bộ mã hệ thống (dấu chấm → gạch nối):')
them, chan, _ = dong_bo(cur, 'MatCode', 'matCode', 'matCodeMoi', 'NAP_NEN_20260822', ghi=GHI)
if GHI: cn.commit()
if chan:
    for c in chan[:10]:
        canh_bao.append(f'va chạm mã: {c}')

# ══ Kiểm sau nạp ═══════════════════════════════════════════════════════════
print('\n' + '═' * 72)
cur.execute('SELECT count(*) FROM "Vendor"');                             v_t = cur.fetchone()[0]
cur.execute('SELECT count(*) FROM "Vendor" WHERE "thieuMst"');            v_m = cur.fetchone()[0]
cur.execute('SELECT count(*) FROM "Vendor" WHERE "taxCode" IS NULL');     v_n = cur.fetchone()[0]
cur.execute('SELECT count(*) FROM "MatCode"');                            m_t = cur.fetchone()[0]
cur.execute("""SELECT count(*) FROM "MatCode" WHERE "mappingStatus"='ACTIVE_MATCHED'""")
m_a = cur.fetchone()[0]
cur.execute("""SELECT count(*) FROM "MatCode" WHERE "mappingStatus"='DE-XUAT'""")
m_d = cur.fetchone()[0]
cur.execute('SELECT count(*) FROM "MatCodeMap"');                         map_t = cur.fetchone()[0]
cur.execute('SELECT count(*) FROM "MatCode" WHERE "matCodeMoi" IS NOT NULL'); m_moi = cur.fetchone()[0]

def kiem(ten, that, dich):
    dau = '✓' if that == dich else '✗'
    if that != dich: canh_bao.append(f'{ten}: {that} ≠ đích {dich}')
    print(f'  {dau} {ten:38s} {that:>6} / {dich}')

kiem('2.1 Vendor',                      v_t,  310)
kiem('2.2 Vendor có cờ thiếu MST',      v_m,   97)
kiem('    (đối chứng) Vendor không MST', v_n,  97)
kiem('2.3 MatCode',                     m_t,  9653 + len(de_xuat))
kiem('    trong đó ACTIVE_MATCHED',     m_a,  2018)
kiem('2.4 MatCode cờ DE-XUAT',          m_d,  len(de_xuat))
print(f'    MatCodeMap (từ điển mã)              {map_t:>6}')
print(f'    MatCode đã có mã gạch nối            {m_moi:>6} / {m_t}')

if canh_bao:
    print('\n  ⚠ CẢNH BÁO:')
    for c in canh_bao: print(f'    · {c}')
else:
    print('\n  Không có cảnh báo.')
if not GHI: print('\n○  Chạy thử — chưa ghi gì.')
cn.close()
