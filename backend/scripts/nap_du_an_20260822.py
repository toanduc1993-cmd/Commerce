# -*- coding: utf-8 -*-
"""BƯỚC 3 — nạp một dự án từ thư mục DU-AN-<mã>/.            22/08/2026

  3.1 095-PR-ITEMS.tsv            → "PrDetail"                558
  3.2 095-PR-CAC-LAN-DU-TRU.tsv   → da_lan_du_tru              41
  3.3 095-PR-LICH-SU-DU-TRU.tsv   → da_lich_su_du_tru         973
  3.4 095-BANG-NOI-ITEM-MATCODE   → da_noi_item_matcode       558
  3.5 095-BAO-GIA-BID.tsv         → da_bao_gia                908
  3.6 095-PHIEU-NHAP-KE-TOAN.tsv  → da_phieu_nhap_ke_toan     546
  3.7 095-HO-SO-SCAN-INDEX.tsv    → da_ho_so_scan           1.039
  3.8 095-DOI-CHIEU-LECH-TONG.tsv → da_doi_chieu_lech_tong     80

DÙNG LẠI CHO DỰ ÁN SAU: python3 nap_du_an_20260822.py --du-an 097 --ghi
Chỉ cần thư mục DU-AN-097/ có đúng 8 tệp đặt tên theo cùng khuôn.

LẶP LẠI ĐƯỢC: mọi lệnh ghi đều ON CONFLICT DO UPDATE trên khoá chính đã thiết
kế ở ddl_du_an_20260822.sql. Nạp lại cùng bộ KHÔNG nhân đôi dòng.

KHÔNG tự quyết thay người: ứng viên mã vật tư để nguyên CHO-DUYET; tên NCC khớp
không chắc thì để trống + gắn cờ; item lệch tổng chỉ gắn cờ, không cân đối lại số.
"""
import csv, io, os, sys, datetime, psycopg2

GHI = '--ghi' in sys.argv
MA_DA = '095'
if '--du-an' in sys.argv:
    MA_DA = sys.argv[sys.argv.index('--du-an') + 1]

V   = '/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
THU = f'{V}/IBSHI/mua-hang/04.DATA-CHUAN-SCMS/DU-AN-{MA_DA}'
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
    return None if s in ('', 'nan', 'None', 'N/A') else s

def so(v):
    s = str(v or '').strip().replace(',', '')
    if s in ('', 'nan', 'None', 'N/A'): return None
    try: return float(s)
    except ValueError: return None

def ngay(v):
    s = chu(v)
    if not s: return None
    for khuon in ('%d/%m/%Y', '%Y-%m-%d', '%d-%m-%Y'):
        try: return datetime.datetime.strptime(s, khuon).date()
        except ValueError: pass
    return None

def doc(ten):
    """Trả về (số_dòng_nguồn, dict). Số dòng tính cả dòng tiêu đề nên khớp với
    số dòng thật trong tệp khi mở bằng trình soạn thảo."""
    with io.open(f'{THU}/{ten}', encoding='utf-8-sig') as f:
        dong = [d for d in f if not d.startswith('#')]
    return [(i + 2, r) for i, r in enumerate(csv.DictReader(dong, delimiter='\t'))]

print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — không ghi gì. Thêm --ghi để ghi thật.')
print(f'   Dự án {MA_DA} · nguồn {THU}\n')
cn = psycopg2.connect(DSN); cn.set_client_encoding('UTF8'); cur = cn.cursor()
canh_bao = []
T = lambda n: f'{MA_DA}-{n}'          # nhãn nguồn tệp

# ── Dự án + phiếu yêu cầu (vỏ chứa cho 3.1) ───────────────────────────────
# PR REV40 là MỘT bản tổng hợp, nguồn không có số PR riêng từng dòng — nên tạo
# đúng một phiếu đại diện, đặt tên nói rõ nó là bản REV40, không bịa số PR.
TEN_DA = {'095': 'BISON (VOGT POWER PROJECT) — SCR System'}.get(MA_DA, f'Dự án {MA_DA}')
MA_PROJECT, PR_REF = f'25-VPI-I-{MA_DA}', f'PR-{MA_DA}-REV40'
if GHI:
    cur.execute("""INSERT INTO "Project" (id, code, name, "updatedAt")
                   VALUES (gen_random_uuid()::text, %s, %s, now())
                   ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name, "updatedAt"=now()
                   RETURNING id""", (MA_PROJECT, TEN_DA))
    pid = cur.fetchone()[0]
    cur.execute("""INSERT INTO "PurchaseRequisition"
                     (id, "projectId", "prRef", department, status, "docNo", "revNo", "updatedAt")
                   VALUES (gen_random_uuid()::text, %s, %s, 'KY-THUAT', 'APPROVED', %s, 40, now())
                   ON CONFLICT ("prRef") DO UPDATE SET "projectId"=EXCLUDED."projectId", "updatedAt"=now()
                   RETURNING id""", (pid, PR_REF, PR_REF))
    pr_id = cur.fetchone()[0]
    cn.commit()
else:
    pr_id = None

# ── 3.4 trước 3.1: cần mã chính thức để đổ vào PrDetail.matCode ───────────
r34 = doc(f'{T("BANG-NOI-ITEM-MATCODE")}.tsv')
noi, ma_chinh_thuc = [], {}
for n, r in r34:
    item, kq = chu(r.get('item')), chu(r.get('ket_qua'))
    if not item: continue
    mc = chu(r.get('mat_code')) if kq == 'NOI-DUY-NHAT' else None
    if mc: ma_chinh_thuc[item] = mc
    noi.append((MA_DA, item, chu(r.get('phan_muc')), chu(r.get('profile')), chu(r.get('grade')),
                kq, mc, chu(r.get('ung_vien')), chu(r.get('ghi_chu')),
                chu(r.get('trang_thai')), T('BANG-NOI-ITEM-MATCODE'), n))

# ── 3.1 · Dòng nhu cầu PR ─────────────────────────────────────────────────
r31 = doc(f'{T("PR-ITEMS")}.tsv')
items = []
for n, r in r31:
    item = chu(r.get('item'))
    if not item: continue
    items.append((pr_id, item, chu(r.get('mo_ta')) or item, chu(r.get('profile')),
                  chu(r.get('grade')), chu(r.get('dvt')) or 'Kg',
                  so(r.get('don_trong')) or 0, so(r.get('net_qty')) or 0,
                  so(r.get('net_kg')) or 0, so(r.get('total_qty')) or 0,
                  so(r.get('total_kg')) or 0,
                  chu(r.get('ma_vt_ky_thuat')), ma_chinh_thuc.get(item),
                  'BANG-NOI-095' if ma_chinh_thuc.get(item) else None))

# ── 3.2 · Danh mục lần dự trù ─────────────────────────────────────────────
r32 = doc(f'{T("PR-CAC-LAN-DU-TRU")}.tsv')
lan = [(MA_DA, int(chu(r.get('lan_du_tru'))), ngay(r.get('ngay')),
        int(so(r.get('so_item_phat_sinh')) or 0), so(r.get('tong_kg')),
        T('PR-CAC-LAN-DU-TRU'), n)
       for n, r in r32 if chu(r.get('lan_du_tru')) is not None]

# ── 3.3 · Lịch sử dự trù chi tiết ─────────────────────────────────────────
r33 = doc(f'{T("PR-LICH-SU-DU-TRU")}.tsv')
lich_su = [(MA_DA, chu(r.get('item')), int(chu(r.get('lan_du_tru'))), ngay(r.get('ngay')),
            so(r.get('qty')), so(r.get('kg')), chu(r.get('dvt')),
            chu(r.get('phan_muc')), chu(r.get('mo_ta')), T('PR-LICH-SU-DU-TRU'), n)
           for n, r in r33 if chu(r.get('item'))]

# ── 3.5 · Báo giá (đối chiếu tên NCC về "Vendor") ─────────────────────────
cur.execute('SELECT code, lower(name), lower(coalesce("shortName", \'\')) FROM "Vendor"')
kho_ncc = cur.fetchall()
def doi_chieu_ncc(sheet):
    """Chỉ nhận khi tên NCC nằm gọn trong tên sổ và CHỈ khớp đúng một NCC.
    Mơ hồ hay không thấy ⇒ trả None + cờ, KHÔNG đoán."""
    s = (sheet or '').lower().strip()
    if not s: return None, 'CHUA-DOI-CHIEU'
    trung = {c for c, ten, tat in kho_ncc
             if (tat and len(tat) >= 4 and tat in s) or (len(ten) >= 6 and ten in s)}
    if len(trung) == 1: return trung.pop(), 'KHOP'
    if len(trung) > 1:  return None, 'KHONG-CHAC'
    return None, 'KHONG-KHOP'

r35 = doc(f'{T("BAO-GIA-BID")}.tsv')
bao_gia = []
for n, r in r35:
    vc, co_ = doi_chieu_ncc(chu(r.get('sheet')))
    bao_gia.append((MA_DA, T('BAO-GIA-BID'), n, chu(r.get('goi')), chu(r.get('sheet')),
                    chu(r.get('an')), chu(r.get('subject')), chu(r.get('item')),
                    chu(r.get('mo_ta')), chu(r.get('profile')), chu(r.get('grade')),
                    so(r.get('sl_pr')), so(r.get('sl_mua')), so(r.get('don_gia')),
                    so(r.get('thanh_tien')), vc, co_))

# ── 3.6 · Phiếu nhập kho kế toán ──────────────────────────────────────────
r36 = doc(f'{T("PHIEU-NHAP-KE-TOAN")}.tsv')
phieu = [(MA_DA, T('PHIEU-NHAP-KE-TOAN'), n, ngay(r.get('ngay')), chu(r.get('so_ct')),
          chu(r.get('ma_ncc_kt')), chu(r.get('ten_ncc')), chu(r.get('mat_code')),
          chu(r.get('ten_vat_tu')), chu(r.get('dvt')), so(r.get('so_luong')),
          so(r.get('tien')), chu(r.get('dien_giai')))
         for n, r in r36]

# ── 3.7 · Hồ sơ scan ──────────────────────────────────────────────────────
r37 = doc(f'{T("HO-SO-SCAN-INDEX")}.tsv')
scan = [(MA_DA, chu(r.get('khu')) or '(không rõ)', chu(r.get('ten_tep')),
         int(so(r.get('bytes')) or 0), T('HO-SO-SCAN-INDEX'), n)
        for n, r in r37 if chu(r.get('ten_tep'))]

# ── 3.8 · Cờ lệch tổng ────────────────────────────────────────────────────
r38 = doc(f'{T("DOI-CHIEU-LECH-TONG")}.tsv')
lech = [(MA_DA, chu(r.get('item')), chu(r.get('phan_muc')), chu(r.get('mo_ta')),
         chu(r.get('dvt')), so(r.get('total_qty_rev40')), so(r.get('tong_qty_cac_lan')),
         so(r.get('chenh_qty')), so(r.get('total_kg_rev40')), so(r.get('tong_kg_cac_lan')),
         chu(r.get('remarks_1')), chu(r.get('remarks_2')),
         chu(r.get('trang_thai')) or 'CHO-XAC-MINH-KY-THUAT', T('DOI-CHIEU-LECH-TONG'), n)
        for n, r in r38 if chu(r.get('item'))]

print(f'  3.1 dòng nhu cầu PR      {len(items):>5}  (đích 558)')
print(f'  3.2 lần dự trù           {len(lan):>5}  (đích 41)')
print(f'  3.3 lịch sử dự trù       {len(lich_su):>5}  (đích 973)')
print(f'  3.4 nối item ↔ mã        {len(noi):>5}  (đích 558) · chính thức {len(ma_chinh_thuc)}')
print(f'  3.5 báo giá              {len(bao_gia):>5}  (đích 908)')
print(f'  3.6 phiếu nhập           {len(phieu):>5}  (đích 546)')
print(f'  3.7 hồ sơ scan           {len(scan):>5}  (đích 1.039)')
print(f'  3.8 cờ lệch tổng         {len(lech):>5}  (đích 80)')

if GHI:
    # Thứ tự bắt buộc: lần dự trù trước lịch sử (khoá ngoại).
    cur.executemany("""INSERT INTO da_lan_du_tru
        (du_an,lan_du_tru,ngay,so_item_phat_sinh,tong_kg,nguon_tep,so_dong)
        VALUES (%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,lan_du_tru) DO UPDATE SET ngay=EXCLUDED.ngay,
          so_item_phat_sinh=EXCLUDED.so_item_phat_sinh, tong_kg=EXCLUDED.tong_kg,
          nguon_tep=EXCLUDED.nguon_tep, so_dong=EXCLUDED.so_dong, nap_luc=now()""", lan)
    cur.executemany("""INSERT INTO da_lich_su_du_tru
        (du_an,item,lan_du_tru,ngay,qty,kg,dvt,phan_muc,mo_ta,nguon_tep,so_dong)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,item,lan_du_tru) DO UPDATE SET ngay=EXCLUDED.ngay,
          qty=EXCLUDED.qty, kg=EXCLUDED.kg, dvt=EXCLUDED.dvt, phan_muc=EXCLUDED.phan_muc,
          mo_ta=EXCLUDED.mo_ta, nguon_tep=EXCLUDED.nguon_tep, so_dong=EXCLUDED.so_dong,
          nap_luc=now()""", lich_su)
    cur.executemany("""INSERT INTO da_noi_item_matcode
        (du_an,item,phan_muc,profile,grade,ket_qua,mat_code,ung_vien,ghi_chu,trang_thai,
         nguon_tep,so_dong)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,item) DO UPDATE SET ket_qua=EXCLUDED.ket_qua,
          mat_code=EXCLUDED.mat_code, ung_vien=EXCLUDED.ung_vien, ghi_chu=EXCLUDED.ghi_chu,
          trang_thai=EXCLUDED.trang_thai, nguon_tep=EXCLUDED.nguon_tep,
          so_dong=EXCLUDED.so_dong, nap_luc=now()""", noi)
    cur.executemany("""INSERT INTO "PrDetail"
        (id,"prId","itemCode","itemName",profile,grade,uom,"unitWeight","netQty","netWeight",
         "reqQty","reqWeight",remarks,"matCode","matCodeSource","updatedAt")
        VALUES (gen_random_uuid()::text,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,now())
        ON CONFLICT ("prId","itemCode") DO UPDATE SET "itemName"=EXCLUDED."itemName",
          profile=EXCLUDED.profile, grade=EXCLUDED.grade, uom=EXCLUDED.uom,
          "unitWeight"=EXCLUDED."unitWeight", "netQty"=EXCLUDED."netQty",
          "netWeight"=EXCLUDED."netWeight", "reqQty"=EXCLUDED."reqQty",
          "reqWeight"=EXCLUDED."reqWeight", remarks=EXCLUDED.remarks,
          "matCode"=EXCLUDED."matCode", "matCodeSource"=EXCLUDED."matCodeSource",
          "updatedAt"=now()""", items)
    cur.executemany("""INSERT INTO da_bao_gia
        (du_an,nguon_tep,so_dong,goi,sheet,an,subject,item,mo_ta,profile,grade,
         sl_pr,sl_mua,don_gia,thanh_tien,vendor_code,ncc_khop)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,nguon_tep,so_dong) DO UPDATE SET goi=EXCLUDED.goi,
          sheet=EXCLUDED.sheet, item=EXCLUDED.item, don_gia=EXCLUDED.don_gia,
          thanh_tien=EXCLUDED.thanh_tien, vendor_code=EXCLUDED.vendor_code,
          ncc_khop=EXCLUDED.ncc_khop""", bao_gia)
    cur.executemany("""INSERT INTO da_phieu_nhap_ke_toan
        (du_an,nguon_tep,so_dong,ngay,so_ct,ma_ncc_kt,ten_ncc,mat_code,ten_vat_tu,dvt,
         so_luong,tien,dien_giai)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,nguon_tep,so_dong) DO UPDATE SET ngay=EXCLUDED.ngay,
          so_ct=EXCLUDED.so_ct, mat_code=EXCLUDED.mat_code, so_luong=EXCLUDED.so_luong,
          tien=EXCLUDED.tien, dien_giai=EXCLUDED.dien_giai""", phieu)
    cur.executemany("""INSERT INTO da_ho_so_scan (du_an,khu,ten_tep,bytes,nguon_tep,so_dong)
        VALUES (%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,khu,ten_tep) DO UPDATE SET bytes=EXCLUDED.bytes,
          nguon_tep=EXCLUDED.nguon_tep, so_dong=EXCLUDED.so_dong, nap_luc=now()""", scan)
    cur.executemany("""INSERT INTO da_doi_chieu_lech_tong
        (du_an,item,phan_muc,mo_ta,dvt,total_qty_rev40,tong_qty_cac_lan,chenh_qty,
         total_kg_rev40,tong_kg_cac_lan,remarks_1,remarks_2,trang_thai,nguon_tep,so_dong)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (du_an,item) DO UPDATE SET chenh_qty=EXCLUDED.chenh_qty,
          remarks_1=EXCLUDED.remarks_1, remarks_2=EXCLUDED.remarks_2,
          trang_thai=EXCLUDED.trang_thai, nguon_tep=EXCLUDED.nguon_tep,
          so_dong=EXCLUDED.so_dong, nap_luc=now()""", lech)
    cn.commit()
    print('\n  ✓ đã ghi')

if not GHI: print('\n○  Chạy thử — chưa ghi gì.')
cn.close()
