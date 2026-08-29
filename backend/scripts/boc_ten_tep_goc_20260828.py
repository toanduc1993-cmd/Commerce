#!/usr/bin/env python3
"""
boc_ten_tep_goc_20260828.py — lấy TÊN TỆP EXCEL GỐC in ở chân trang phiếu scan.

Anh Hưng cần bản Excel/bản rõ hơn của những phiếu OCR ra kém. Biểu mẫu IBSHI in sẵn
tên tệp nguồn ở chân trang:  "Page 1 of 1    6. PR-BRA-I-090-PM-006-VAT TU bạt PS luu kho.xlsx"
Có tên đó thì anh tìm thẳng trong thư mục, khỏi mò.

VÌ SAO PHẢI CẮT RIÊNG DẢI CHÂN TRANG
Chạy OCR cả trang ở 500 dpi bắt được 0/75 dòng này — chữ chân trang quá nhỏ so với phần
còn lại nên tesseract bỏ qua. Cắt riêng 8% cuối trang rồi PHÓNG TO GẤP ĐÔI thì đọc ra.

KHÔNG đòi đuôi tệp sạch: OCR đọc ".xlsx" thành ">isx", "xisx", ".xisx"… Đòi khớp đúng
thì bắt được 0. Nhận diện bằng chỗ đứng (sau "Page N of M") chứ không bằng đuôi tệp,
rồi mới chuẩn hoá vài kiểu đọc lệch đã gặp thật.

    python3 boc_ten_tep_goc_20260828.py --ds <tsv> --ra <json>
"""
import argparse, json, re, signal, sys
from pathlib import Path
from pdf2image import convert_from_path
import pytesseract

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
RE_PAGE = re.compile(r'(?i)page\s*\d+\s*(?:of|/)\s*\d+')
# Kiểu OCR đọc lệch đuôi tệp đã gặp thật trên chứng từ IBSHI
LECH = [(r'(?i)[>x»]\s*[il1]s[xk]$', '.xlsx'), (r'(?i)x\s*is\s*x$', '.xlsx'),
        (r'(?i)\bd\s*oc\s*x$', '.docx'), (r'(?i)\.x[il1]s[xk]$', '.xlsx')]

class QuaGio(Exception): pass
def _chuong(s, f): raise QuaGio()

def chan_trang(tep, dpi=600):
    img = convert_from_path(tep, dpi=dpi, first_page=1, last_page=1)[0]
    W, H = img.size
    dai = img.crop((0, int(H * 0.90), W, H)).resize((W * 2, int(H * 0.10) * 2))
    s = pytesseract.image_to_string(dai, lang='vie+eng', config='--oem 1 --psm 6')
    return re.sub(r'\s+', ' ', s).strip()

def ten_goc(s):
    """Phần đứng SAU 'Page N of M' chính là tên tệp nguồn."""
    m = RE_PAGE.search(s)
    if not m: return None
    t = s[m.end():].strip(' .|-–—')
    if len(t) < 8: return None
    for rx, dung in LECH:
        t2 = re.sub(rx, dung, t)
        if t2 != t: t = t2; break
    # chữ I trong mã dự án hay bị đọc thành số 1: "PR-BRA-1-090" → "PR-BRA-I-090"
    t = re.sub(r'(?<=[A-Z])-1-(?=\d{3})', '-I-', t)
    return t[:120]

def main():
    a = argparse.ArgumentParser()
    a.add_argument('--ds', required=True); a.add_argument('--ra', required=True)
    a.add_argument('--han', type=int, default=90)
    a = a.parse_args()

    ds = [x.split('\t') for x in Path(a.ds).read_text().rstrip('\n').split('\n')]
    ra, co = [], 0
    signal.signal(signal.SIGALRM, _chuong)
    for i, c in enumerate(ds, 1):
        tep = c[3]
        signal.alarm(a.han)
        try:
            tho = chan_trang(tep)
            t = ten_goc(tho)
        except QuaGio:
            tho, t = '(quá giờ)', None
        except Exception as e:
            tho, t = f'({type(e).__name__})', None
        finally:
            signal.alarm(0)
        if t: co += 1
        ra.append({'tep': tep, 'ten': Path(tep).name, 'chan_trang': tho[:160], 'ten_goc': t})
        if i % 15 == 0 or i == len(ds):
            print(f'  {i}/{len(ds)} · bắt được {co} tên tệp gốc', flush=True)

    Path(TM / a.ra).write_text(json.dumps(ra, ensure_ascii=False, indent=1))
    print(f'\n✓ {co}/{len(ds)} phiếu có tên tệp gốc → {TM / a.ra}')
    for r in [x for x in ra if x['ten_goc']][:8]:
        print(f'   {r["ten"][:44]:44} → {r["ten_goc"][:58]}')

main()
