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

def doc_so(chu):
    """Trả về số nguyên, hoặc None nếu không đọc ra."""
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
    ]
    ok = 0
    for chu, mong in THU:
        c = doc_so(chu)
        d = '✓' if c == mong else '✗'
        ok += c == mong
        print(f'  {d} {c!s:>14} (mong {mong:,}) ← {chu[:58]}'.replace(',', '.'))
    print(f'\n{ok}/{len(THU)} đúng')
