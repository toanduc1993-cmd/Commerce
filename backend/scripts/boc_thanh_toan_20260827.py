#!/usr/bin/env python3
"""
boc_thanh_toan_20260827.py — bóc Giấy đề nghị thanh toán (BM QT19-TC-01) ra cấu trúc.

NGUỒN: 24 hồ sơ thuộc 090/095, nhận dạng theo tiêu đề biểu mẫu (không theo thư mục —
thư mục 06-HOA-DON hoá ra chứa 26 phiếu PR chứ gần như không có hoá đơn nào).

PHÉP KIỂM SẴN TRONG CHỨNG TỪ
Biểu mẫu ghi tiền HAI LẦN: bằng số và bằng chữ. 24/24 hồ sơ đều có dòng "Bằng chữ".
Bóc cả hai rồi ĐỐI CHIẾU. Lệch thì gắn cờ, KHÔNG tự chọn bên nào — OCR đọc sai số và
đọc sai chữ theo hai kiểu khác hẳn nhau, nên hai đường cùng ra một số sai là gần như
không xảy ra; ngược lại, lệch nhau nghĩa là có ít nhất một bên sai và cần người xem.

KHÔNG ĐOÁN:
  · dự án nào không bắt được mã đầy đủ thì để trống, không suy từ tên tệp ở bước này
  · dòng chi tiết nào không có số tiền thì bỏ, không gán 0
  · tổng không đọc được thì để None, không lấy tổng dòng chi tiết thay thế

    python3 boc_thanh_toan_20260827.py
"""
import json, re, sys, unicodedata, collections
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from so_bang_chu import doc_so

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
LOAI_TT = {'Đề nghị thanh toán', 'Đề nghị tạm ứng', 'Quyết toán'}

RE_MA_DA   = re.compile(r'\b(\d{2})\s*[-–]\s*([A-Z]{3})\s*[-–]\s*[A-Z1lI]\s*[-–]\s*(\d{2,3})\b')
RE_TIEN    = re.compile(r'\b\d{1,3}(?:[.,]\d{3})+\b')
RE_NGUOI   = re.compile(r'ng[uư][ơờo]i\s+[dđ][eêề]\s*ngh[iị]\s*:?\s*([^\n|]{3,42})', re.I)
RE_NOIDUNG = re.compile(r'n[oộ]i\s+dung\s+thanh\s+to[aá]n\s*:?\s*([^\n|]{3,150})', re.I)
RE_HUONG   = re.compile(r'[dđ][oơ]n\s+v[iị]\s+h[uư][oở]ng\s*:?\s*([^\n|]{3,90})', re.I)
# Số hợp đồng hay bị OCR NGẮT DÒNG giữa chừng ("1510-\n2025/NH/IBS"). Cắt ở dấu cách
# thì ra "1510-" — cụt, không nối được về ContractDetail. Cho phép khoảng trắng bên
# trong rồi cắt ở "ký"/"ngày", vì hai chữ đó luôn đứng ngay sau số trên biểu mẫu này.
RE_HD      = re.compile(r'h[oợ]p\s*[-–]?\s*[dđ][oồ]ng\s+(?:kinh\s+t[eế]|mua\s+b[aá]n|nguy[eê]n\s+t[aắ]c)?\s*s[oốô]\.?\s*:?\s*([0-9A-Za-z/\-\.\s]{4,48})', re.I)
RE_CAT_HD  = re.compile(r'\s*(k[yý]\s*ng[aà]y|ng[aà]y|k[yý]\b|[,;|]).*$', re.I | re.S)
RE_NGAY    = re.compile(r'ng[aà]y\s+(\d{1,2})\s*[/\-\.]\s*(\d{1,2})\s*[/\-\.]\s*(20\d{2})')

def so(t):
    """'22,096,200' hoặc '2.448.001' → 22096200 / 2448001."""
    return int(re.sub(r'[.,]', '', t))

def kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    return ''.join(c for c in unicodedata.normalize('NFD', s)
                   if unicodedata.category(c) != 'Mn').lower()

def mot_tep(d):
    chu = '\n'.join(t.get('chu', '') for t in d.get('trang', []))
    k = kd(chu)
    r = {'tep': d['tep'], 'ten': d['ten'], 'so_trang': len(d.get('trang', [])), 'co': []}

    m = RE_NGUOI.search(chu);   r['nguoi_de_nghi'] = m.group(1).strip() if m else None
    m = RE_NOIDUNG.search(chu); r['noi_dung']      = m.group(1).strip() if m else None
    m = RE_HUONG.search(chu);   r['don_vi_huong']  = m.group(1).strip() if m else None
    m = RE_HD.search(chu)
    if m:
        x = RE_CAT_HD.sub('', m.group(1))
        # OCR ghi "ngày" nhưng chữ 'à' không thuộc lớp ký tự nên chuỗi bắt được dừng ở
        # "ng" — phép cắt trên không nhận ra đó là đầu chữ "ngày". Bỏ nốt mẩu chữ ngắn
        # đứng sau khoảng trắng ở cuối; số hợp đồng thật không kết thúc bằng mẩu rời.
        x = re.sub(r'\s+[A-Za-z]{1,4}$', '', x)
        r['so_hop_dong'] = re.sub(r'\s+', '', x).strip(' .-') or None
    else:
        r['so_hop_dong'] = None
    m = RE_NGAY.search(chu)
    r['ngay_hop_dong'] = f'{int(m.group(3))}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else None

    # dự án — chỉ nhận mã đầy đủ
    r['du_an'] = sorted({f'{y}-{x}-I-{int(n):03d}' for y, x, n in RE_MA_DA.findall(chu.upper())})

    # ── tổng bằng SỐ: lấy ở dòng "Tổng cộng", nếu không có thì "Cộng" ──────────
    tong_so = None
    for nhan in (r'(?:t[oôố]ng\s+c[oôộ]ng)', r'(?:^|\n)\s*c[oôộ]ng\b'):
        for mm in re.finditer(nhan + r'[^\n]{0,60}', k):
            t = RE_TIEN.findall(mm.group(0))
            if t:
                tong_so = max(so(x) for x in t); break
        if tong_so is not None: break
    r['tong_bang_so'] = tong_so

    # ── tổng bằng CHỮ ────────────────────────────────────────────────────────
    mc = re.search(r'b[aằ]ng\s+ch[uữ][^\n]{0,220}', chu, re.I)
    r['tong_bang_chu'] = doc_so(mc.group(0)) if mc else None
    r['cau_bang_chu']  = mc.group(0)[:160].strip() if mc else None

    # ── đối chiếu hai đường ──────────────────────────────────────────────────
    a, b = r['tong_bang_so'], r['tong_bang_chu']
    if a is None and b is None:   r['doi_chieu'] = 'KHÔNG ĐỌC ĐƯỢC TỔNG'
    elif a is None:               r['doi_chieu'] = 'CHỈ CÓ BẰNG CHỮ'
    elif b is None:               r['doi_chieu'] = 'CHỈ CÓ BẰNG SỐ'
    elif a == b:                  r['doi_chieu'] = 'KHỚP'
    else:                         r['doi_chieu'] = 'LỆCH'
    r['tong'] = b if r['doi_chieu'] in ('KHỚP', 'CHỈ CÓ BẰNG CHỮ') else (
                a if r['doi_chieu'] == 'CHỈ CÓ BẰNG SỐ' else None)

    # ── dòng chi tiết ────────────────────────────────────────────────────────
    # Bảng chi tiết nằm giữa "…chi tiết như sau" và "Bằng chữ". Phần lớn hồ sơ chỉ có
    # MỘT dòng (thanh toán trọn một hợp đồng); dòng nhiều chỉ xuất hiện khi tách theo
    # DỰ ÁN hoặc theo HOÁ ĐƠN. Không ép ra nhiều dòng: lấy đúng những gì biểu mẫu ghi.
    # Bỏ ba dòng tổng kết (Cộng · VAT · Tổng cộng) — chúng là tổng, không phải dòng hàng.
    RE_BO = re.compile(r'^\s*(c[oôộ]ng|vat|t[oôổố]ng\s+c[oôộ]ng|thu[eế])\b', re.I)
    RE_HD_SO = re.compile(r'h[oó]a\s*[-–]?\s*[dđ][oơ]n\s+s[oốô]\.?\s*:?\s*(\d{3,8})', re.I)
    # Dò mốc TRÊN BẢN BỎ DẤU rồi lấy DÒNG GỐC theo chỉ số — không dò thẳng trên chữ có
    # dấu, vì OCR đọc dấu rất thất thường ("chi tiết"/"chỉ tiết"/"chi tiêt"). Dò theo
    # dòng nên không phải tính lệch vị trí giữa hai bản.
    dong = []
    cac_dong = chu.split('\n')
    kdd = [kd(x) for x in cac_dong]
    i0 = next((i for i, x in enumerate(kdd) if re.search(r'chi\s*ti[e]?t\s+nh[uw]\s+sau', x)), None)
    i1 = next((i for i, x in enumerate(kdd) if i0 is not None and i > i0
               and re.search(r'bang\s+chu', x)), None)
    vung = cac_dong[i0 + 1:i1] if i0 is not None and i1 is not None else []
    for d_ in vung:
        if RE_BO.match(kd(d_).strip(' |:')): continue
        t = RE_TIEN.findall(d_)
        if not t: continue
        ma = RE_MA_DA.findall(d_.upper())
        hd = RE_HD_SO.search(d_)
        mo_ta = re.sub(r'\s+', ' ', re.sub(r'[|_—–]+', ' ', d_)).strip()
        dong.append({
            'mo_ta': mo_ta[:110],
            'du_an': (lambda y, x, n: f'{y}-{x}-I-{int(n):03d}')(*ma[0]) if ma else None,
            'so_hoa_don': hd.group(1) if hd else None,
            'so_tien': max(so(z) for z in t),
        })
    r['dong'] = dong
    r['tong_dong'] = sum(x['so_tien'] for x in dong) if dong else None
    return r

def main():
    lc = {x['tep']: x for x in json.loads((TM / 'loai_chung_tu.json').read_text())}
    can = {k for k, v in lc.items()
           if v['du_an'] in ('095', '090', 'CẢ 090 VÀ 095') and (LOAI_TT & set(v['loai']))}

    ra = []
    for f in ('tt_hd_tesseract.ndjson', 'tt_hd_chu_nhung.ndjson'):
        for l in (TM / f).open():
            d = json.loads(l)
            if d['tep'] in can: ra.append(mot_tep(d))

    print(f'\n═══ BÓC {len(ra)} GIẤY ĐỀ NGHỊ THANH TOÁN ═══\n')
    c = collections.Counter(r['doi_chieu'] for r in ra)
    print('  Đối chiếu SỐ với CHỮ:')
    for k, v in c.most_common(): print(f'     {v:3}  {k}')
    print()
    for ten, khoa in (('có người đề nghị', 'nguoi_de_nghi'), ('có số hợp đồng', 'so_hop_dong'),
                      ('có ngày hợp đồng', 'ngay_hop_dong'), ('có đơn vị hưởng', 'don_vi_huong'),
                      ('có nội dung', 'noi_dung')):
        print(f'  {sum(1 for r in ra if r[khoa]):3}/{len(ra)}  {ten}')
    print(f'  {sum(1 for r in ra if r["du_an"]):3}/{len(ra)}  có mã dự án đầy đủ')
    print(f'  {sum(1 for r in ra if r["dong"]):3}/{len(ra)}  có dòng chi tiết  '
          f'(tổng {sum(len(r["dong"]) for r in ra)} dòng)')

    tong = sum(r['tong'] or 0 for r in ra)
    print(f'\n  Tổng tiền các hồ sơ ĐỌC CHẮC ĐƯỢC: {tong:,} đ'.replace(',', '.'))

    lech = [r for r in ra if r['doi_chieu'] == 'LỆCH']
    if lech:
        print(f'\n  ── {len(lech)} hồ sơ LỆCH giữa số và chữ, cần người xem ──')
        for r in lech[:8]:
            print(f'     số {r["tong_bang_so"]:>15,} · chữ {r["tong_bang_chu"]:>15,}  {r["ten"][:44]}'
                  .replace(',', '.'))

    (TM / 'thanh_toan_boc.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1))
    print(f'\n✓ ghi {TM / "thanh_toan_boc.json"}')

main()
