#!/usr/bin/env python3
"""
boc_hop_dong_ngan_20260828.py — bóc 113 hợp đồng trong rổ 01-HOP-DONG của chị Ngần.

HAI PHÉP KIỂM ĐỘC LẬP, SẴN TRONG CHỨNG TỪ — không tin một đường:
  1. TỪNG DÒNG:  số lượng × đơn giá = thành tiền   (chứng từ in cả ba số)
  2. TOÀN PHIẾU: tổng bằng SỐ  ↔  tổng bằng CHỮ    (99/113 hợp đồng có "Bằng chữ")
Dòng nào không qua phép 1 thì giữ nguyên số đọc được nhưng GẮN CỜ, không sửa cho khớp.
Hợp đồng nào lệch ở phép 2 thì không nạp tiền, chờ người soát.

VÌ SAO KHÔNG SỬA SỐ CHO KHỚP: OCR đọc "46:000,00" (nhầm dấu chấm thành hai chấm) là
chuyện thường. Nếu thấy lệch rồi tự chỉnh một số cho phép nhân đúng thì ta đang BỊA ra
con số hợp lý, và mất luôn dấu hiệu để người soát biết chỗ nào cần xem.

Số tiếng Việt: "405.000,00" · "46:000,00" · "2.760.000" · kiểu Anh "1,638,000".
"""
import json, pickle, re, sys, unicodedata, collections
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from so_bang_chu import doc_so, doc_tien

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

def kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    return ''.join(c for c in unicodedata.normalize('NFD', s)
                   if unicodedata.category(c) != 'Mn').lower()

# Số tiền/số lượng: cho phép OCR đọc '.' thành ':' hoặc ';'.
# TUYỆT ĐỐI KHÔNG cho dấu cách vào lớp ký tự này: "46:000,00 2.760.000" sẽ dính thành
# MỘT số 46 nghìn tỷ, và phép kiểm SL × đơn giá hỏng hết — đo được 2% qua thay vì 90%.
# Số trên chứng từ luôn cách nhau bằng khoảng trắng; đó chính là ranh giới cần giữ.
RE_SO = re.compile(r'\d[\d.,:;]{0,18}\d|\d')

def so(t):
    """Chuỗi số kiểu Việt/Anh → float. Trả None nếu không ra số hợp lệ."""
    t = str(t).strip().replace(' ', '').replace(':', '.').replace(';', '.')
    if not re.fullmatch(r'[\d.,]+', t or ''): return None
    # phần thập phân là cụm CUỐI có 1-2 chữ số sau dấu phân cách
    m = re.fullmatch(r'(.*)[.,](\d{1,2})', t)
    if m and re.search(r'[.,]\d{3}', m.group(1) + '.000'):
        nguyen, le = m.group(1), m.group(2)
    else:
        nguyen, le = t, ''
    nguyen = re.sub(r'[.,]', '', nguyen)
    if not nguyen.isdigit(): return None
    try: return float(f'{nguyen}.{le}') if le else float(nguyen)
    except ValueError: return None

RE_DAU  = re.compile(r'ten hang|ten vat tu|commodity|description of goods')
RE_CUOI = re.compile(r'cong tien hang|tong tien hang|tong cong|cong \(|total amount|'
                     r'thue suat|thue gtgt|nguoi mua hang|dai dien ben')

# Dấu hiệu KHÔNG PHẢI tên hàng hoá — rút từ 24 dòng rác thật của PN371/PN366.
RE_RAC_DONG = re.compile(r'phone|fax|\btel\b|street|floor|e-?mail|@|bill of lading|clause|'
                         r'carrier|consignee|shipper|pallet|www\.|http|ma loai ?hinh|'
                         r'ma phan loai|to khai|invoice no|\bb/l\b|container|reverse side|'
                         r'prejudice', re.I)

def dong_dang_ngo(h):
    """Trả lý do loại, hoặc None nếu dòng dùng được.
       Dòng đã qua phép kiểm a×b=c thì KHÔNG bao giờ loại."""
    if h.get('bac') != 'CHUA-KIEM-DUOC':
        return None
    t = (h.get('ten') or '').strip()
    if len(t) < 6: return 'quá ngắn'
    if RE_RAC_DONG.search(kd(t)): return 'địa chỉ/vận đơn/hải quan'
    if not re.search(r'[a-z]', kd(t)): return 'không có chữ cái nào'
    return None

# 01/09/2026 — CHẶN CÂU VĂN BỊ NHẬN NHẦM LÀ DÒNG HÀNG.
# Câu mở đầu pháp lý và số tài khoản có đủ ba con số nên lọt vào bảng, và tệ hơn là
# LỌT QUA cả phép kiểm nhân một cách tình cờ:
#     "Căn cứ vào Bộ luật Dân sự số 91/2015/QH13"   → 2015 × 1 = 2017  [KHOP-3-SO]
#     "Tài khoản số: 3160 2010 14345"               → 3160 × 2010 = 14345
# Đo trên 3.723 dòng: 57 dòng là câu văn (1%), trong đó 15 dòng mang nhãn đã kiểm được.
# Phép nhân KHÔNG cứu được ở đây, nên phải chặn bằng ĐẦU CÂU — thứ mà hàng hoá không có.
RE_CAU_VAN = re.compile(
    r'(?i)^\s*(c[aă]n c[uứ]|h[oô]m nay|t[aà]i kho[aả]n|đ[iị]a ch[iỉ]|đi[eệ]n tho[aạ]i'
    r'|m[aã] s[oố] thu[eế]|đ[aạ]i di[eệ]n|b[eê]n [ab]\b|ng[aâ]n h[aà]ng|do [oô]ng|do b[aà]'
    r'|ch[uứ]c v[uụ]|email|fax|website|đi[eề]u \d|c[oộ]ng ho[aà]|đ[oộ]c l[aậ]p'
    r'|theo (quy|h[oợ]p)|k[eế]t lu[aậ]n|ngh[iị] đ[iị]nh|th[oô]ng t[uư])')

def bang_hang(chu):
    d = chu.split('\n'); k = [kd(x) for x in d]
    i0 = next((i for i, x in enumerate(k) if RE_DAU.search(x)), None)
    if i0 is None: return []
    i1 = next((i for i in range(i0 + 1, len(k)) if RE_CUOI.search(k[i])), min(i0 + 60, len(d)))
    ra = []
    for dong in d[i0 + 1:i1]:
        t = dong.strip(' |')
        if len(t) < 10: continue
        cs = [so(x) for x in RE_SO.findall(t)]
        cs = [x for x in cs if x is not None and x > 0]
        if len(cs) < 3: continue                     # cần ít nhất SL · đơn giá · thành tiền
        # Tên hàng: chữ trước con số lớn đầu tiên, bỏ số thứ tự dòng
        ten = re.sub(r'^\W*\d{1,2}\s*[|.)]?\s*', '', t)
        ten = re.split(r'\s{2,}|\|', ten)[0]
        ten = re.sub(r'\s+', ' ', ten).strip(' .|-_')
        if len(ten) < 5 or not re.search(r'[A-Za-zÀ-ỹ]{3}', ten): continue
        if RE_CAU_VAN.match(ten): continue           # câu văn, không phải hàng hoá
        # ĐỂ PHÉP NHÂN TỰ CHỈ RA CỘT NÀO LÀ CỘT NÀO.
        # Đoán "ba số cuối" là sai: dòng còn có số thứ tự, số trong quy cách
        # (Ø0.8mm, SM-70), và cột trọng lượng ở nhiều mẫu hợp đồng. Đo được chỉ 16% qua.
        # Thay bằng: thử mọi bộ ba (a, b, c) theo đúng thứ tự xuất hiện, giữ bộ nào
        # thoả a × b = c. Chính phép tính trên chứng từ xác định cột, không phải tôi đoán.
        # Nếu nhiều bộ cùng thoả thì lấy bộ có c LỚN NHẤT — thành tiền là số lớn nhất dòng.
        tot = None
        for i in range(len(cs)):
            for j in range(i + 1, len(cs)):
                for m in range(j + 1, len(cs)):
                    a, b, c2 = cs[i], cs[j], cs[m]
                    if c2 < 1000: continue                 # thành tiền không thể vài trăm
                    if abs(a * b - c2) <= max(1.0, 0.01 * c2):
                        if tot is None or c2 > tot[2]: tot = (a, b, c2)
        if tot:
            sl, dg, tt = tot; bac = 'KHOP-3-SO'
        else:
            # BẬC 2 — SUY RA SỐ LƯỢNG. Nhiều dòng OCR bỏ sót hẳn cột số lượng:
            # "Thép tròn D14*6000 · 14.909,09 · 104.364" — 104.364 ÷ 14.909,09 = đúng 7,0.
            # Chia hai số ĐÃ ĐỌC ĐƯỢC không phải là bịa; nhưng vẫn gắn cờ riêng để phân
            # biệt với dòng chứng từ in đủ ba số. Chỉ nhận khi thương ra SỐ SẠCH
            # (tròn tới 2 chữ số thập phân) — thương lẻ nghĩa là ghép nhầm cột.
            tt = max(cs)
            sl = dg = None
            for g in sorted(cs, reverse=True):
                if g >= tt or g < 100: continue        # đơn giá phải nhỏ hơn thành tiền
                q = tt / g
                if q <= 0 or q > 1e6: continue
                if abs(q - round(q, 2)) <= 1e-9 and abs(tt - round(q, 2) * g) <= max(1.0, 0.005 * tt):
                    sl, dg = round(q, 2), g; break
            if sl is not None:
                bac = 'SUY-RA-SO-LUONG'
            else:
                sl, dg = cs[-3], cs[-2]; tt = cs[-1]; bac = 'CHUA-KIEM-DUOC'
        ra.append({'ten': ten[:130], 'so_luong': sl, 'don_gia': dg, 'thanh_tien': tt,
                   'bac': bac, 'nhan_khop': bac != 'CHUA-KIEM-DUOC', 'so_tho': cs[-6:]})
    return ra

def main():
    ban = pickle.load(open('/tmp/.hd_ban.pkl', 'rb'))
    ra = []
    for tep, v in ban.items():
        chu = v['chu']; k = kd(chu)
        r = {'tep': tep, 'ten': v['ten'], 'nguon': v['nguon'], 'so_trang': v['tr']}
        # SỐ HỢP ĐỒNG — phải bám vào chữ "hợp đồng/HĐKT/Contract No", KHÔNG bắt bừa
        # chữ sau từ "Số". Bản trước bắt cả "Số tài khoản" → "taikhoan", "Số tiền cần"
        # → "TIENCAN": 46/109 số bóc được là rác, mà đây là KHOÁ module 4 gom nhóm.
        # Thêm hai điều kiện bắt buộc: có CHỮ SỐ và có dấu "/" hoặc "-" — mọi số hợp
        # đồng thật ở đây đều có (1405-2026/HĐKT/NH-IBS · 01T5.26/IBSHI-PCH).
        # 29/08/2026 — BỎ DẤU CÁCH khỏi lớp ký tự. Để dấu cách trong đó thì biểu thức
        # ăn tiếp qua khoảng trắng sang từ kế bên, rồi re.sub(r'\s+','') dán lại thành
        # "1405-2026/HĐKT/NH-IBSkyng" (nuốt "ký ngày"). Đo trên 113 hồ sơ: 62/97 số bóc
        # được dính đuôi bẩn, chỉ 2/5 khớp đáp án gõ tay. Bỏ dấu cách → 0 bẩn, 5/5 khớp.
        # ĐÂY LÀ LỖI ĐÃ MẮC MỘT LẦN ở biểu thức bắt số tiền — dấu cách trong lớp ký tự
        # dính "46:000,00 2.760.000" thành một số. Không cho dấu cách vào lớp ký tự.
        r['so_hop_dong'] = None
        # Hợp đồng ngoại có dạng riêng SELLER-IBS/YYMMDDHPnn, OCR đọc lẫn O↔0, I↔1 và
        # đọc dấu "/" thành khoảng trắng. Bám vào cụm "SALES CONTRACT NO" — cụm này chỉ
        # có ở loại hợp đồng đó nên không đụng hợp đồng trong nước.
        m = re.search(r'(?i)sales\s*contract\s*n[o0]\.?\s*[:.]?\s*([A-Z][A-Z0-9]{2,10})'
                      r'\s*[-–—]\s*(?:IBS|[1I]BS|8S|EBS|TBS)\s*[/ ]?\s*(\d{6}[A-Z0-9]{2,8})', chu)
        if m:
            r['so_hop_dong'] = f'{m.group(1).upper()}-IBS/' + m.group(2).upper().replace('O','0').replace('I','1')
        for rx in (() if r['so_hop_dong'] else (
                   r'(?i)h[oợ]p\s*[-–]?\s*[dđ][oồ]ng[^\n]{0,46}?s[oốô]\s*[:.]?\s*([0-9A-Za-zĐđ][0-9A-Za-zĐđ/\-.]{4,32})',
                   r'(?i)\bH[ĐD]KT?\s*[:.]?\s*([0-9A-Za-zĐđ][0-9A-Za-zĐđ/\-.]{4,32})',
                   r'(?i)contract\s*n[o0]\.?\s*[:.]?\s*([0-9A-Za-z][0-9A-Za-z/\-.]{4,32})',
                   r'(?i)s[oốô]\s*[:.]?\s*(\d[0-9A-Za-zĐđ/\-.]{3,30}[/\-][0-9A-Za-zĐđ/\-.]{1,16})')):
            m = re.search(rx, chu)
            if not m: continue
            t = re.sub(r'\s+', '', m.group(1)).strip('.-')
            if re.search(r'\d', t) and re.search(r'[/\-]', t) and len(t) >= 5:
                r['so_hop_dong'] = t; break
        m = re.search(r'ng[aà]y\s+(\d{1,2})\s*[/\-. ]\s*(\d{1,2})\s*[/\-. ]\s*(20\d{2})', chu, re.I)
        r['ngay'] = f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else None
        m = re.search(r'(?i)(?:m[aã]\s*s[oốô]\s*thu[eế]|\bMST\b|tax\s*code)\s*:?\s*(\d[\d\- ]{8,16})', chu)
        r['mst'] = re.sub(r'\D', '', m.group(1)) if m else None
        # tổng bằng SỐ
        tong = None
        # 01/09/2026 — DUYỆT MỌI LẦN KHỚP, không dừng ở lần đầu.
        # Chữ vòng 1 ghép hai nguồn: Apple Vision trước, Docling sau. Vision trả MỖI KHỐI
        # MỘT DÒNG nên "Tổng cộng" đứng trơ một mình, con số ở dòng khác; Docling giữ
        # nguyên hàng bảng nên nhãn và số cùng dòng. re.search dừng ở lần khớp đầu tiên
        # → luôn trúng bản Vision rỗng số rồi bỏ cuộc.
        # Đo được: 937/1210 hợp đồng bị gắn "CHỈ CÓ BẰNG CHỮ", chỉ 2 tệp KHỚP.
        # Cửa sổ nới 70 → 200 ký tự vì một hàng bảng markdown dài hơn một dòng thường.
        for rx in (r'(?i)t[oổô]ng\s+c[oộ]ng\s+ti[eề]n[^\n]{0,200}', r'(?i)t[oổô]ng\s+c[oộ]ng[^\n]{0,200}',
                   r'(?i)total\s+payment[^\n]{0,200}', r'(?i)t[oổô]ng\s+ti[eề]n[^\n]{0,200}'):
            for mm in re.finditer(rx, chu):
                cs = [so(x) for x in RE_SO.findall(mm.group(0))]
                cs = [x for x in cs if x and x > 1000]
                if cs: tong = max(cs); break
            if tong is not None: break
        r['tong_bang_so'] = tong
        mc = re.search(r'(?i)(?:b[aằ]ng\s+ch[uữ]|amount\s+in\s+words)[^\n]{0,220}', chu)
        # 29/08/2026 — ĐỌC CẢ PHẦN LẺ. Chứng từ ngoại tệ ghi "…tám mươi chín Cents" và
        # bằng số ghi 11.892,89; bản cũ dùng doc_so() trả 11.892 nên gắn cờ LỆCH OAN.
        # Đã gặp thật: giấy đề nghị mở LC IBSHI-GNEE/2608-18 ngày 21/08/2026.
        tt = doc_tien(mc.group(0)) if mc else None
        r['tong_bang_chu'] = tt['so'] if tt else None
        r['bang_chu_co_le'] = bool(tt and tt['le'] is not None)
        r['tien_te_bang_chu'] = tt['tien_te'] if tt else None
        a, b = r['tong_bang_so'], r['tong_bang_chu']
        # có phần lẻ thì so chặt tới xu; không có thì nới 1 đơn vị cho sai số làm tròn
        dung_sai = 0.011 if r['bang_chu_co_le'] else 1
        r['doi_chieu'] = ('KHÔNG ĐỌC ĐƯỢC' if a is None and b is None else
                          'CHỈ CÓ BẰNG CHỮ' if a is None else 'CHỈ CÓ BẰNG SỐ' if b is None else
                          'KHỚP' if abs(a - b) <= dung_sai else 'LỆCH')
        # 29/08/2026 — LỌC DÒNG KHÔNG PHẢI HÀNG HOÁ.
        # PN371 bóc ra 25 "dòng hàng" mà mở tay ra chỉ có 1: 24 dòng kia là địa chỉ,
        # số điện thoại, vận đơn, mã hải quan — bộ dựng bảng thấy có ba con số trên
        # một dòng là nhận. Nạp chúng vào sổ là nạp hàng hoá không tồn tại.
        # LUẬT: dòng ĐÃ QUA phép kiểm a×b=c thì TIN TUYỆT ĐỐI, bất kể tên trông ra sao —
        # tên hàng ở đây là "Thép U200*80*7,5*11*12000", lọc theo tỷ lệ chữ cái sẽ giết
        # nhầm (đo thử: mất 125 dòng đã kiểm được). Chỉ lọc dòng CHƯA kiểm được.
        r['hang'] = [h for h in bang_hang(chu) if not dong_dang_ngo(h)]
        # Cờ cảnh báo: văn bản không có tiêu đề hợp đồng nào → nhiều khả năng đây là bộ
        # hồ sơ khác bị xếp nhầm rổ (phiếu nhập kho, vận đơn…). Không tự loại, chỉ báo.
        r['khong_thay_tieu_de_hop_dong'] = not re.search(
            r'(?i)h[oợ]p\s*[-–]?\s*[dđ][oồ]ng\s+(kinh\s+t[eế]|mua\s+b[aá]n|nguy[eê]n\s+t[aắ]c)'
            r'|sales?\s+contract\b|[dđ]i[eề]u\s+1\s*:?\s*h[aà]ng\s+h[oó]a', chu)
        # 29/08/2026 — KHÔNG PHẢI BẢNG NÀO CỘNG DÒNG CŨNG RA TỔNG.
        # Công văn đề nghị thanh toán của WINWIN HD ghi 4 dòng, trong đó dòng 4 = dòng 1
        # trừ dòng 3 ("(4)=(1)-(3)"). Cộng bốn dòng lại ra con số vô nghĩa, rồi phép kiểm
        # "cộng dòng = tổng" báo lệch — báo sai, vì bảng ấy vốn không phải bảng cộng.
        # Dấu hiệu nhận biết nằm ngay trong nhãn dòng: có biểu thức (n)=(n)±(n).
        r['bang_dan_xuat'] = bool(re.search(r'\(\s*\d\s*\)\s*=\s*\(\s*\d\s*\)\s*[-−+]\s*\(\s*\d\s*\)', chu))
        r['tong_dong'] = (None if r['bang_dan_xuat'] else
                          round(sum(h['thanh_tien'] for h in r['hang']), 2) if r['hang'] else None)
        ra.append(r)

    n = len(ra)
    print(f'\n═══ BÓC {n} HỢP ĐỒNG ═══\n')
    c = collections.Counter(r['doi_chieu'] for r in ra)
    print('  Đối chiếu tổng SỐ ↔ CHỮ:')
    for k2, v in c.most_common(): print(f'     {v:3}  {k2}')
    coH = [r for r in ra if r['hang']]
    dong = [h for r in ra for h in r['hang']]
    khop = [h for h in dong if h['nhan_khop']]
    print(f'\n  {len(coH):3}/{n}  hợp đồng bóc được bảng hàng')
    print(f'  {len(dong):3}     dòng hàng tổng cộng')
    bacs = collections.Counter(h.get('bac') for h in dong)
    for b, v in bacs.most_common():
        print(f'  {v:3}     {b}  ({100*v//max(len(dong),1)}%)')
    for nhan, khoa in (('có số hợp đồng', 'so_hop_dong'), ('có ngày ký', 'ngay'), ('có MST bên bán', 'mst')):
        print(f'  {sum(1 for r in ra if r[khoa]):3}/{n}  {nhan}')
    (TM / 'hop_dong_ngan_boc.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1))
    print(f'\n✓ ghi {TM / "hop_dong_ngan_boc.json"}')

main()
