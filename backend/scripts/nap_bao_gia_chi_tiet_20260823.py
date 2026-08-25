# -*- coding: utf-8 -*-
"""Bóc giá chào theo KHỐI NHÀ CUNG CẤP từ tracker → da_bao_gia_chi_tiet. 23/08/2026

Vì sao phải viết lại: bộ E4B cũ lấy đơn giá ở cột I — đó là cột DỰ TOÁN, luôn N/A,
nên 908 dòng đã nạp trắng giá. Giá chào thật nằm ở khối riêng của từng NCC, từ cột
L trở đi, mỗi NCC ba cột (Phạm vi · Đơn giá · Thành tiền), cuối bảng có dòng Xếp hạng.

Mã NCC lấy từ da_anh_xa_ncc — CHỈ dòng anh Hưng đã duyệt. Tên chưa duyệt hoặc ngoài
sổ thì để trống mã + gắn cờ, không đoán.

KHÔNG quy đổi tiền tệ, KHÔNG tính lại thành tiền. Giữ số gốc + đơn vị đọc từ tiêu đề.

Chạy: python3 scripts/nap_bao_gia_chi_tiet_20260823.py [--du-an 095] [--ghi]
"""
import io, os, re, sys, json, collections
import openpyxl, psycopg2
from openpyxl.utils import get_column_letter

GHI   = '--ghi' in sys.argv
MA_DA = sys.argv[sys.argv.index('--du-an')+1] if '--du-an' in sys.argv else '095'
V   = '/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
TEN_TEP = f'2026 08 07 Theo dõi dự án {MA_DA}_Rev D1.xlsx'
TRK = f'{V}/IBSHI/mua-hang/00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật 07-08-2026/{TEN_TEP}'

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
    raise SystemExit('Không tìm thấy DATABASE_URL')

# Khuôn mã item — MỖI DỰ ÁN MỘT KHUÔN, không gộp làm một.
#
# Gộp chung là hỏng: nếu nới khuôn 095 cho vừa 090 thì "I95-VTC01" (nhãn NHÓM,
# chưa có số món) cũng lọt vào như một item. Đã thử và thấy lọt thật.
#
#   095: I95-VTC01-004   ba đoạn, đoạn giữa là phân mục
#        I95-VTC02-022A  có đuôi chữ
#   090: I90-A1          HAI đoạn, chữ cái là nhóm A/B/C   (433 mã)
#        I90-A5A         có đuôi chữ                        (  3 mã)
#        I90-C87-A       lại thành ba đoạn                  (  1 mã)
#
# Khuôn cũ đòi đúng ba đoạn nên khớp 0/238 ô cột A của tracker 090, trong khi
# với 095 khớp 1161/1162. Năm dạng trên là liệt kê hết từ hai tệp PR, không
# phải nới theo cảm tính.
KHUON_MA = {
    '090': r'^I90-[A-Z]+\d+[A-Z]?(-[A-Z0-9]+)?$',
    '095': r'^I95-[A-Z0-9]+-\d+[A-Z]?$',
}
MA_ITEM = re.compile(KHUON_MA.get(MA_DA, rf'^I{MA_DA[-2:]}-[A-Z0-9]+-\d+[A-Z]?$'), re.I)

def doc_don_vi(tieu_de):
    """Đọc tiền tệ / cơ sở tính / tình trạng VAT từ NGUYÊN VĂN tiêu đề cột.
    Không đoán theo độ lớn con số — 0,73 có thể là USD/kg mà cũng có thể là gì khác."""
    t = ' '.join(str(tieu_de or '').split())
    tl = t.lower()
    # Bẫy: "Đơn giá Tính 26300 VNĐ/USD" KHÔNG phải giá USD — đó là giá VNĐ đã quy đổi,
    # phần "VNĐ/USD" là TỶ GIÁ. Phải bắt mẫu tỷ giá TRƯỚC khi xét chữ 'usd'.
    ty_gia = None
    m = re.search(r'(\d[\d.,]{3,})\s*(?:vnđ|vnd)\s*/\s*usd', tl)
    if m:
        try: ty_gia = float(m.group(1).replace('.', '').replace(',', ''))
        except ValueError: ty_gia = None
        tien = 'VND'
    else:
        tien = 'USD' if 'usd' in tl else ('VND' if ('vnd' in tl or 'vnđ' in tl) else None)
    co_so = None
    for k, v in (('/kg', 'KG'), ('/psc', 'PSC'), ('/pcs', 'PCS'),
                 ('/m2', 'M2'), ('/m3', 'M3'), ('/set', 'SET'), ('/tấn', 'TAN')):
        if k in tl: co_so = v; break
    if co_so is None and 'cif' in tl: co_so = 'CIF'
    truoc_vat = True if ('trước vat' in tl or 'chưa vat' in tl or 'chưa có vat' in tl) else None
    return tien, co_so, truoc_vat, ty_gia

# Tỷ giá thật nằm trong khoảng này. 1000 hay 1.1 KHÔNG phải tỷ giá — đó là đổi
# đơn vị và hệ số VAT, bắt nhầm là hỏng.
_TY_GIA = re.compile(r'(?<![\d.])(2[0-9]\d{3})(?![\d.])')

def doc_cong_thuc(ct, gia_hien):
    """Đọc loại tiền THẬT từ công thức của ô, thắng tiêu đề cột.

    Trả (đơn_giá_VNĐ, tỷ_giá, trước_VAT) nếu ô là giá ngoại tệ quy từ VNĐ,
    ngược lại (None, None, None).

    Bốn kiểu gặp thật trong tracker 095:
      =19300/1.1/26300   NGỌC HIẾU — CHIA tỷ giá ⇒ ô đang là USD, gốc là VNĐ
      =19500/1.1/26300   APEC      — như trên
      =0.8116*26300      Gnee      — NHÂN tỷ giá ⇒ ô đã là VNĐ, giữ nguyên
      =26300*1.15        EYANG     — nhân, nhưng ra 30.245: đây là TỶ GIÁ nhân hệ
                                     số, không phải giá. Không cứu được, để nguyên
                                     cho lớp nghi vấn bắt.
    """
    if not isinstance(ct, str) or not ct.startswith('='):
        return None, None, None
    m = _TY_GIA.search(ct)
    if not m:
        return None, None, None
    ty = float(m.group(1))
    truoc = ct[:m.start()].rstrip()
    if not truoc.endswith('/'):        # nhân tỷ giá → ô đã là VNĐ, không đụng
        return None, None, None
    if not isinstance(gia_hien, (int, float)) or gia_hien <= 0:
        return None, None
    # Công thức có chia cho hệ số VAT thì giá là TRƯỚC VAT — bằng chứng nằm ngay
    # trong công thức, mạnh hơn việc dò chữ "trước VAT" ở tiêu đề. Cột R của APEC
    # tiêu đề không ghi gì nhưng công thức =19500/1.1/26300 nói rõ đã bỏ VAT.
    tvat = bool(re.search(r'/\s*1\.(1|08|05)(?![\d])', ct))
    # Nhân ngược lại tỷ giá để lấy về giá VNĐ mà nhà cung cấp thật sự chào.
    return gia_hien * ty, ty, tvat

print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để ghi thật')
print(f'   Dự án {MA_DA} · {TEN_TEP}\n')

# ── Bảng ánh xạ NCC đã duyệt ───────────────────────────────────────────────
cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
cur.execute("""SELECT ten_trong_sheet, vendor_codes, trang_thai
               FROM da_anh_xa_ncc WHERE du_an=%s""", (MA_DA,))
AX = {t: (c, tt) for t, c, tt in cur.fetchall()}
duyet = sum(1 for _, tt in AX.values() if tt == 'DA-DUYET')
print(f'   bảng ánh xạ: {len(AX)} tên · {duyet} đã duyệt')
if duyet == 0:
    sys.exit('DỪNG — chưa có tên NCC nào được duyệt, chạy sau khi anh Hưng duyệt.')

# ── Bóc ─────────────────────────────────────────────────────────────────────
wb = openpyxl.load_workbook(TRK, data_only=True)
# 25/08/2026 — mở THÊM bản giữ công thức. Tiêu đề cột có thể nói dối, công thức
# thì không: ô O12 sheet "Giải tình MCL" ghi tiêu đề "Đơn giá trước VAT (VNĐ/KG)"
# nhưng công thức là =19300/1.1/26300, tức giá đã quy sang USD. Anh Hưng chỉ ra:
# Ngọc Hiếu là đơn vị NỘI ĐỊA, chào VNĐ — 19.300 đ/kg mới là giá thật.
wb_ct = openpyxl.load_workbook(TRK, data_only=False)
rows, thieu_ten, bo_qua_item = [], collections.Counter(), collections.Counter()
sua_theo_ct = collections.Counter()   # ô nào bị công thức lật lại loại tiền
bo_qua_cot = collections.Counter()
so_dot = 0

for s in wb.sheetnames:
    ws = wb[s]
    ws_ct = wb_ct[s]
    if 'BID ANALYSIS' not in str(ws.cell(1, 1).value or '').upper():
        continue
    so_dot += 1

    # Dòng tiêu đề khối NCC = dòng đầu tiên (8..12) có ô chứa "đơn giá" từ cột J trở đi.
    hr = next((r for r in range(8, 13)
               if any('đơn giá' in str(ws.cell(r, c).value or '').lower()
                      for c in range(10, ws.max_column + 1))), None)
    if not hr:
        continue

    # Dòng "Xếp hạng" — phòng TM tự chấm, nằm ở cột B.
    r_hang = next((r for r in range(1, ws.max_row + 1)
                   if 'xếp hạng' in str(ws.cell(r, 2).value or '').lower()), None)

    for c in range(10, ws.max_column + 1):
        tieu_de = str(ws.cell(hr, c).value or '')
        if 'đơn giá' not in tieu_de.lower():
            continue
        # Tên NCC nằm ở dòng ngay trên, thường lệch trái 1-2 cột (ô gộp).
        ten = next((' '.join(str(ws.cell(hr - 1, cc).value).split())
                    for cc in (c - 1, c - 2, c)
                    if ws.cell(hr - 1, cc).value
                    and len(str(ws.cell(hr - 1, cc).value).strip()) > 2
                    and 'phạm vi' not in str(ws.cell(hr - 1, cc).value).lower()), None)
        if not ten or 'dự toán' in ten.lower():
            # Cột dự toán KHÔNG phải nhà cung cấp.
            # Cột không dò được tên: đã kiểm tay — đó là bảng báo giá gốc của NCC
            # dán nguyên vào bên phải sheet (vd "WINWIN grating" cột Z..AG), LỆCH
            # MỘT DÒNG so với khối chuẩn nên ghép vào item cột A sẽ gán sai giá.
            # Giá đó đã có ở khối chuẩn K/L/M của chính NCC ấy → bỏ là đúng.
            # Chỉ báo cột NÀO THẬT SỰ làm rơi giá của item — cột rỗng thì im lặng,
            # kêu cả cột rỗng chỉ làm loãng cảnh báo.
            mat = sum(1 for r in range(hr + 1, ws.max_row + 1)
                      if isinstance(ws.cell(r, c).value, (int, float))
                      and ws.cell(r, c).value > 0
                      and MA_ITEM.match(' '.join(str(ws.cell(r, 1).value or '').split())))
            if mat:
                bo_qua_cot[f'{s}|{get_column_letter(c)}'] = mat
            continue

        codes, tt = AX.get(ten, (None, None))
        if tt == 'DA-DUYET':   khop, ma = 'KHOP', codes
        elif tt == 'NGOAI-SO': khop, ma = 'NGOAI-SO', []
        else:
            khop, ma = 'CHUA-DUYET', []
            if tt is None: thieu_ten[ten] += 1

        tien, co_so, truoc_vat, ty_gia = doc_don_vi(tieu_de)
        c_pv = c - 1 if 'phạm vi' in str(ws.cell(hr, c - 1).value or '').lower() else None
        c_tt = c + 1 if 'thành tiền' in str(ws.cell(hr, c + 1).value or '').lower() else None
        hang = ws.cell(r_hang, c).value if r_hang else None
        hang = int(hang) if isinstance(hang, (int, float)) else None

        for r in range(hr + 1, ws.max_row + 1):
            item = str(ws.cell(r, 1).value or '').strip()
            if not item:
                continue
            dg = ws.cell(r, c).value
            if not isinstance(dg, (int, float)) or dg <= 0:
                continue
            if not MA_ITEM.match(item):
                bo_qua_item[item[:40]] += 1     # dòng Tổng, tiêu đề, ô gộp… không nối được
                continue
            tt_val = ws.cell(r, c_tt).value if c_tt else None

            # CÔNG THỨC THẮNG TIÊU ĐỀ. Ô nào CHIA cho tỷ giá thì con số hiện ra là
            # ngoại tệ, dù tiêu đề ghi gì; giá NCC thật sự chào là số VNĐ trước đó.
            dg_thuc, tien_thuc, tg_thuc = float(dg), tien, ty_gia
            vnd, ty, tvat = doc_cong_thuc(ws_ct.cell(r, c).value, dg)
            if vnd is not None:
                dg_thuc, tien_thuc, tg_thuc = vnd, 'VND', ty
                if tvat:
                    truoc_vat = True
                sua_theo_ct[f'{s}|{get_column_letter(c)}'] += 1

            rows.append((
                MA_DA, TEN_TEP, s, r, get_column_letter(c), item, ten,
                json.dumps(ma or [], ensure_ascii=False), khop,
                (str(ws.cell(r, c_pv).value).strip() if c_pv and ws.cell(r, c_pv).value else None),
                dg_thuc,
                float(tt_val) if isinstance(tt_val, (int, float)) else None,
                tien_thuc, co_so, truoc_vat, ' '.join(tieu_de.split()), hang, tg_thuc,
            ))

print(f'   quét {so_dot} đợt · bóc {len(rows)} dòng giá\n')
if sua_theo_ct:
    print(f'   ⚑ công thức lật lại loại tiền ở {sum(sua_theo_ct.values())} ô '
          f'(tiêu đề nói một đằng, công thức một nẻo):')
    for k, n in sua_theo_ct.most_common():
        print(f'        {k} × {n}')

k = collections.Counter(r[8] for r in rows)
print(f'   nối được mã NCC : {k["KHOP"]}')
print(f'   NCC ngoài sổ    : {k["NGOAI-SO"]}')
print(f'   chưa duyệt      : {k["CHUA-DUYET"]}')
t = collections.Counter(r[12] or '(không rõ)' for r in rows)
print(f'   tiền tệ         : ' + ' · '.join(f'{a} {b}' for a, b in t.most_common()))
print(f'   có xếp hạng     : {sum(1 for r in rows if r[16] is not None)}')
print(f'   có thành tiền   : {sum(1 for r in rows if r[11] is not None)}')
if thieu_ten:
    print(f'\n   ⚠ {len(thieu_ten)} tên NCC chưa có trong bảng ánh xạ: '
          + ', '.join(list(thieu_ten)[:5]))
if bo_qua_cot:
    print(f'   ℹ bỏ có chủ đích {sum(bo_qua_cot.values())} ô ở {len(bo_qua_cot)} cột không dò '
          f'được tên NCC — bảng báo giá gốc dán vào, LỆCH MỘT DÒNG so với khối chuẩn nên '
          f'ghép sẽ gán sai giá; giá đó đã có ở khối chuẩn của chính NCC ấy: '
          + ', '.join(f'{k}×{v}' for k, v in bo_qua_cot.items()))
if bo_qua_item:
    print(f'   ⚠ bỏ {sum(bo_qua_item.values())} ô giá gắn vào dòng không phải item: '
          + ', '.join(f'"{a}"×{b}' for a, b in bo_qua_item.most_common(5)))

if GHI:
    cur.executemany("""
      INSERT INTO da_bao_gia_chi_tiet
        (du_an,nguon_tep,dot,so_dong_sheet,cot_don_gia,item,ten_ncc_sheet,
         vendor_codes,ncc_khop,pham_vi,don_gia,thanh_tien,tien_te,co_so,truoc_vat,
         tieu_de_cot,xep_hang,ty_gia)
      VALUES (%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
      ON CONFLICT (du_an,nguon_tep,dot,so_dong_sheet,cot_don_gia) DO UPDATE SET
        item=EXCLUDED.item, ten_ncc_sheet=EXCLUDED.ten_ncc_sheet,
        vendor_codes=EXCLUDED.vendor_codes, ncc_khop=EXCLUDED.ncc_khop,
        pham_vi=EXCLUDED.pham_vi, don_gia=EXCLUDED.don_gia,
        thanh_tien=EXCLUDED.thanh_tien, tien_te=EXCLUDED.tien_te,
        co_so=EXCLUDED.co_so, truoc_vat=EXCLUDED.truoc_vat,
        tieu_de_cot=EXCLUDED.tieu_de_cot, xep_hang=EXCLUDED.xep_hang,
        ty_gia=EXCLUDED.ty_gia, nghi_van=NULL, nap_luc=now(),
        -- Nạp lại có thể LẬT loại tiền của một dòng (công thức thắng tiêu đề).
        -- Dòng lật từ USD sang VNĐ mà còn giữ tỷ giá đã áp thì phạm ràng buộc
        -- "không quy đổi hai lần" và huỷ cả mẻ. Bỏ tỷ giá áp, chốt lại sau.
        ty_gia_ap_dung=NULL
    """, rows)
    cn.commit()
    cur.execute('SELECT count(*) FROM da_bao_gia_chi_tiet WHERE du_an=%s', (MA_DA,))
    print(f'\n   ✓ trong bảng: {cur.fetchone()[0]} dòng')
    cur.execute('SELECT count(*) FROM da_bao_gia')
    print(f'   ✓ da_bao_gia giữ nguyên: {cur.fetchone()[0]} dòng')
else:
    print('\n○  Chạy thử — chưa ghi gì.')
cn.close()
