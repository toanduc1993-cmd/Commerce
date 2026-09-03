#!/usr/bin/env python3
"""
so_bang_chu.py — đọc số tiền viết BẰNG CHỮ tiếng Việt ra số.

VÌ SAO CẦN
Giấy đề nghị thanh toán (BM QT19-TC-01) ghi tiền HAI LẦN: một lần bằng số, một lần
bằng chữ. 24/24 hồ sơ đều có dòng "Bằng chữ". Đây là phép kiểm tổng SẴN CÓ TRONG
CHỨNG TỪ — và là phép kiểm mạnh, vì OCR đọc sai CHỮ theo kiểu khác hẳn khi đọc sai
SỐ; hai đường cùng sai ra đúng một giá trị là gần như không xảy ra.

Chấp nhận các kiểu OCR đọc lệch đã gặp thật: "lim"→lăm · "murơi"→mươi · "mối"→mốt.
Không nhận ra chữ nào thì trả None — KHÔNG đoán.
"""
import re, unicodedata

def _kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()

DON_VI = {'khong': 0, 'mot': 1, 'hai': 2, 'ba': 3, 'bon': 4, 'nam': 5,
          'sau': 6, 'bay': 7, 'tam': 8, 'chin': 9,
          'lam': 5, 'moi': 1, 'tu': 4}
# "linh"/"lẻ" chỉ là chữ ĐỆM cho hàng chục rỗng ("hai trăm linh năm"). Coi chúng là
# chữ số 0 thì chúng chiếm mất chỗ và nuốt luôn chữ số đứng sau — "hai trăm linh năm
# nghìn" ra 200.000 thay vì 205.000. Phải bỏ qua hẳn.
DEM = {'linh', 'le', 'chan'}
# Kiểu OCR đọc lệch đã gặp thật trên chứng từ IBSHI
LECH = {'lim': 'lam', 'muroi': 'muoi', 'moi': 'mot', 'muo': 'muoi', 'nghin': 'nghin',
        'ngan': 'nghin', 'muai': 'muoi', 'trarn': 'tram', 'trarm': 'tram',
        'miroi': 'muoi', 'mrioi': 'muoi', 'muroi.': 'muoi', 'bon': 'bon', 'bpn': 'bon'}
# Chữ ĐƠN VỊ TIỀN — gặp là DỪNG. Chứng từ ngoại tệ ghi "…ba USD và hai mươi Cents":
# đọc lấn sang phần cent thì cộng nhầm phần lẻ vào phần nguyên (11.753 hoá 11.780).
KET = {'dong', 'usd', 'cent', 'cents', 'xu', 'eur', 'jpy', 'cny', 'rmb'}
BAC = {'ty': 10**9, 'trieu': 10**6, 'nghin': 10**3}

# Chữ chỉ ĐƠN VỊ LẺ (1/100 đơn vị chính). Tách riêng khỏi KET vì phần lẻ PHẢI đọc,
# không phải bỏ. Chứng từ ngoại tệ ghi "…tám mươi chín Cents" và bằng số ghi 11.892,89
# — vứt phần lẻ đi là sinh cờ LỆCH oan (đã gặp thật ở hồ sơ mở LC ngày 21/08/2026).
LE = {'cent', 'cents', 'xu', 'penny', 'pence'}
CHINH = {'dong', 'usd', 'eur', 'jpy', 'cny', 'rmb', 'vnd'}

# "mười/mươi" là chữ bị OCR bóp méo nhiều nhất trong bộ chứng từ này — nguyên âm đôi
# ươ hay bị đọc thành uu/ur/ir/ai/io. Đã gặp thật: Muười · muroi · miroi · mrioi · muai.
# Liệt kê từng biến thể là chạy theo không kịp; bắt bằng khuôn thì một luật chịu cả lớp.
# Khuôn cố tình HẸP: bắt đầu bằng m, giữa toàn nguyên âm/r/w, KHÔNG kết thúc bằng phụ âm
# (để "mot" và "moi"→mốt không lọt vào).
RE_MUOI = re.compile(r'^m[uwroia]{2,5}$')

def _sua_lech(w):
    """Chuẩn hoá một từ đã bỏ dấu về từ chuẩn. Trả lại nguyên từ nếu không nhận ra."""
    if w in LECH: return LECH[w]
    if w in DON_VI or w in BAC or w in KET or w in DEM or w in ('muoi', 'tram'): return w
    if RE_MUOI.match(w) and w not in ('moi', 'mai', 'mua'): return 'muoi'
    return w

def _doc_cum(tu):
    """Đọc một dãy từ đã lọc thành số nguyên. Trả (số, đã_thấy_bậc)."""
    tong, nhom, giu = 0, 0, None
    thay_bac = False
    for w in tu:
        if w in BAC:
            if giu is not None:
                nhom += giu; giu = None
            tong += nhom * BAC[w]; nhom = 0; thay_bac = True
        elif w == 'tram':
            nhom += (giu if giu is not None else 0) * 100; giu = None
        elif w == 'muoi':
            nhom += (giu if giu is not None else 1) * 10; giu = None
        elif w in DEM:
            continue
        elif w in DON_VI:
            giu = DON_VI[w] if giu is None else giu
    if giu is not None:
        nhom += giu
    return tong + nhom, thay_bac

def doc_tien(chu):
    """Đọc CẢ phần nguyên VÀ phần lẻ. Trả dict hoặc None.
       {'so': float, 'nguyen': int, 'le': int|None, 'tien_te': str|None}
       Phần lẻ chỉ nhận khi câu có chữ cent/xu — không tự chế."""
    if not chu:
        return None
    t = _kd(chu)
    t = t.split('bang chu')[-1]
    t = t.lstrip(' :.,;-–—')
    t = re.split(r'\.\s|\.$|/|ch[uw]ng t[uw]|ngay de xuat', t)[0]
    tu = [_sua_lech(w) for w in re.findall(r'[a-z]+', t)]
    giu_lai = {'muoi', 'tram'} | set(DEM)
    tu = [w for w in tu if w in DON_VI or w in BAC or w in KET or w in giu_lai]
    if not tu:
        return None
    # cắt ở chữ đơn vị tiền ĐẦU TIÊN: trái là phần nguyên, phải là phần lẻ (nếu có)
    vt = next((i for i, w in enumerate(tu) if w in KET), len(tu))
    nguyen, thay_bac = _doc_cum(tu[:vt])
    tien_te = tu[vt].upper() if vt < len(tu) else None
    le = None
    duoi = tu[vt + 1:]
    vt_le = next((i for i, w in enumerate(duoi) if w in LE), None)
    if vt_le is not None:
        v, _ = _doc_cum(duoi[:vt_le])
        le = v if 0 <= v < 100 else None
    if not (thay_bac or nguyen):
        return None
    return {'so': nguyen + (le or 0) / 100.0, 'nguyen': nguyen, 'le': le,
            'tien_te': tien_te if tien_te in {c.upper() for c in CHINH} else tien_te}

def doc_so(chu):
    """Trả về số nguyên (phần nguyên), hoặc None. Giữ nguyên cho chỗ đang gọi."""
    r = doc_tien(chu)
    return r['nguyen'] if r else None

def _doc_so_cu(chu):
    """Bản cũ, giữ để đối chứng khi soát lại."""
    if not chu:
        return None
    t = _kd(chu)
    t = t.split('bang chu')[-1]
    # OCR hay ghi "Bằng chữ:." — dấu chấm ngay sau nhãn. Cắt câu ở dấu chấm mà không
    # bỏ dấu câu thừa trước thì phần đầu ra RỖNG và cả dòng tiền coi như đọc không được.
    t = t.lstrip(' :.,;-–—')
    t = re.split(r'\.\s|\.$|/|ch[uw]ng t[uw]|ngay de xuat', t)[0]
    tu = [LECH.get(w, w) for w in re.findall(r'[a-z]+', t)]
    tu = [w for w in tu if w in DON_VI or w in BAC or w in KET or w in ('muoi', 'tram')]
    if not tu:
        return None

    tong, nhom, giu = 0, 0, None
    thay_bac = False
    for w in tu:
        if w in KET:
            break
        if w in BAC:
            if giu is not None:
                nhom += giu; giu = None
            tong += nhom * BAC[w]; nhom = 0; thay_bac = True
        elif w == 'tram':
            nhom += (giu if giu is not None else 0) * 100; giu = None
        elif w == 'muoi':
            # "mười" đứng đầu nhóm = 10; "mươi" sau một chữ số = chục
            nhom += (giu if giu is not None else 1) * 10; giu = None
        elif w in DEM:
            continue
        elif w in DON_VI:
            giu = DON_VI[w] if giu is None else giu
    if giu is not None:
        nhom += giu
    tong += nhom
    return tong if (thay_bac or tong) else None

if __name__ == '__main__':
    THU = [
        ('Bốn trăm hai mươi lăm triệu, một trăm hai mươi mốt nghìn, năm trăm hai mươi lăm đồng', 425_121_525),
        ('Bốn trăm hai mươi lim triệu, một trăm hai mươi mot nghìn, nam trăm hai mươi lim đông', 425_121_525),
        ('Hai mươi mốt triệu, sáu trăm năm mươi chín nghìn, bốn trăm chín mươi chín đồng', 21_659_499),
        ('Hai mươi mối triệu, sáu trăm năm mươi chín nghìn, bốn trăm chín mươi chín đồng', 21_659_499),
        ('Một tỷ hai trăm triệu đồng', 1_200_000_000),
        ('Mười lăm triệu đồng', 15_000_000),
        ('Hai trăm linh năm nghìn đồng', 205_000),
        ('Chín trăm chín mươi chín đồng', 999),
        # hai ca THẬT gặp trên chứng từ IBSHI ngày 27/08/2026
        ('Mười một nghìn, bảy trăm năm mươi ba USD và hai mươi Cents.', 11_753),
        ('Bồn trăm hai miroi lăm triệu một trăm hai mươi một nghìn năm trăm hai mươi lăm đồng', 425_121_525),
        # ca THẬT ngày 28/08/2026 — hợp đồng 0601-2026/HĐKT/NH-IBS
        ('Chín mươi tư triệu sáu trăm lẻ tám nghìn không trăm chín mươi chín đồng', 94_608_099),
        ('Một tỷ, ba trăm mười sáu triệu, một trăm chín mươi hai nghìn, tám trăm đồng chẵn.', 1_316_192_800),
    ]
    # PHẦN LẺ — ca thật ngày 21/08/2026, giấy đề nghị mở LC IBSHI-GNEE/2608-18.
    # Bằng số ghi 11.892,89 USD. Bản cũ trả 11.892 nên bị gắn cờ LỆCH oan.
    THU_LE = [
        ('Mười một nghìn, tám trăm chín mươi hai USD và tám mươi chín Cents.', 11_892.89, 11_892, 89),
        ('Mười một nghìn, bảy trăm năm mươi ba USD và hai mươi Cents.',        11_753.20, 11_753, 20),
        ('Năm mươi triệu, chín trăm sáu mươi lăm nghìn, hai trăm đồng./.',     50_965_200.0, 50_965_200, None),
    ]
    ok = 0
    for chu, mong in THU:
        c = doc_so(chu)
        d = '✓' if c == mong else '✗'
        ok += c == mong
        print(f'  {d} {c!s:>14} (mong {mong:,}) ← {chu[:58]}'.replace(',', '.'))
    print(f'\n  phần nguyên: {ok}/{len(THU)} đúng')
    ok2 = 0
    print('\n── PHẦN LẺ (cent/xu) ──')
    for chu, mong, mn, ml in THU_LE:
        r = doc_tien(chu)
        dat = r and abs(r['so'] - mong) < 0.005 and r['nguyen'] == mn and r['le'] == ml
        ok2 += bool(dat)
        cu = _doc_so_cu(chu)
        print(f"  {'✓' if dat else '✗'} {r['so'] if r else None!s:>14} "
              f"(nguyên {r['nguyen'] if r else '?'} · lẻ {r['le'] if r else '?'} · "
              f"{r['tien_te'] if r else '?'})  bản cũ trả {cu}")
    print(f'\n  phần lẻ: {ok2}/{len(THU_LE)} đúng')
    print(f'\nTỔNG {ok+ok2}/{len(THU)+len(THU_LE)}')
