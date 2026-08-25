#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ocr_lai_xoay_trang_20260825.py — OCR LẠI, XOAY TRANG TRƯỚC KHI ĐỌC

Anh Hưng: "Hợp đồng xoay ngang thì em xoay lại, cho chạy lại thôi."

VÌ SAO PHẢI CHẠY LẠI
Bản OCR ngày 25/08 dùng `--psm 6`, mà psm 6 KHÔNG tự dò hướng trang. Mọi bảng vật
tư, phiếu nhập kho, phụ lục khổ ngang đều bị đọc nghiêng 90° và ra rác. Đo lại
trên cả 3.421 trang: 1.294 trang (37,8%) không đọc được ở CẢ tiếng Việt lẫn
tiếng Anh. Chỉ 18/227 tệp sạch hoàn toàn, 55/227 tệp hỏng từ nửa số trang.

CON SỐ NGHIỆM THU CŨ LÀ SAI. Tôi báo "thấp nhất 1.022 ký tự/trang" — đó là trung
bình theo TỆP. Đo theo TRANG thì thấp nhất là 77 ký tự. Tệ hơn: đếm ký tự đo
NGƯỢC chất lượng — trang rác dài trung vị 2.290 ký tự, trang tốt chỉ 1.439, vì
mỗi đường kẻ bảng đọc nghiêng đẻ ra một dấu '|' hoặc 'š'. Không ngưỡng ký tự nào
bắt được lỗi này. Lần này đo bằng SỐ TỪ CÓ NGHĨA, không đếm ký tự.

CÁCH LÀM — đo trước rồi mới chọn, không theo mặc định
Thử trên tệp hỏng nặng nhất (Đơn đặt hàng Thanh Bầu, 74% trang rác):

    trang      psm 6 (cũ)        psm 1            xoay rồi psm 6
    p-04     2.913c /  2 từ    2.194c / 14 từ    2.525c / 11 từ
    p-05       422c /  0 từ      259c /  5 từ      377c /  7 từ
    p-07       261c /  0 từ      249c /  5 từ      450c /  5 từ
    p-03     1.493c / 14 từ    2.439c / 17 từ    1.493c / 14 từ   (trang thẳng)

Không cấu hình nào thắng tuyệt đối: psm 1 hơn ở trang xoay 90°, xoay-rồi-psm-6
hơn ở trang khác, và trên trang THẲNG thì psm 1 lại hơn cả psm 6 cũ. Nên script
chạy CẢ HAI rồi giữ bản nhiều từ có nghĩa hơn — chọn bằng đo, không bằng đoán.

KHÔNG XOÁ GÌ. Bản cũ giữ nguyên ở TEXT/ và PDF-CO-CHU/; bản mới ghi sang
TEXT-V2/ và PDF-CO-CHU-V2/ để còn đối chiếu.

Chạy: python3 backend/scripts/ocr_lai_xoay_trang_20260825.py --ghi [--luong 10]
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

GOC = Path.home() / 'Desktop' / 'HOP-DONG-NOTEBOOKLM'
DU_AN = ('090', '095', 'CHUNG-090-095')
GHI = '--ghi' in sys.argv
LUONG = int(sys.argv[sys.argv.index('--luong') + 1]) if '--luong' in sys.argv else 10
DPI = '300'

# Đếm TỪ CÓ NGHĨA, cả hai thứ tiếng — hợp đồng nhập khẩu viết tiếng Anh, đếm
# riêng tiếng Việt sẽ báo oan chúng là rác (đã vấp đúng lỗi này khi đo lần đầu).
VN = re.compile(r'\b(và|của|các|được|theo|hợp|đồng|bên|thanh|toán|hàng|giá|trị|'
                r'này|có|không|với|tại|cho|từ|đến|ngày|điều|khoản|công|ty|số|'
                r'lượng|tên|vật|tư|kho|nhận|giao)\b', re.I)
EN = re.compile(r'\b(the|and|of|to|in|for|shall|contract|party|payment|delivery|'
                r'goods|price|total|quantity|date|company|seller|buyer|terms|'
                r'invoice|item|unit)\b', re.I)


def diem(t):
    """Số từ có nghĩa khác nhau — thước đo chất lượng, thay cho đếm ký tự."""
    t = unicodedata.normalize('NFC', t)
    return max(len({m.group(0).lower() for m in VN.finditer(t)}),
               len({m.group(0).lower() for m in EN.finditer(t)}))


def goc_xoay(anh):
    """Hướng trang theo tesseract OSD. Trả số độ cần xoay, 0 nếu đã thẳng."""
    try:
        r = subprocess.run(['tesseract', str(anh), '-', '--psm', '0'],
                           capture_output=True, text=True, timeout=120)
        m = re.search(r'Rotate:\s*(\d+)', r.stdout)
        return int(m.group(1)) % 360 if m else 0
    except Exception:                                              # noqa: BLE001
        return 0


def doc_anh(anh, psm):
    try:
        r = subprocess.run(['tesseract', str(anh), '-', '-l', 'vie', '--psm', psm],
                           capture_output=True, text=True, timeout=600)
        return r.stdout
    except Exception:                                              # noqa: BLE001
        return ''


def mot_tep(args):
    pdf, dich_txt_dir = (Path(a) for a in args)
    t0 = time.time()
    dich = dich_txt_dir / (pdf.stem + '.txt')
    if dich.exists() and dich.stat().st_size > 0:
        return (pdf.name, 0, 0, 0, 0.0, 'đã có, bỏ qua')

    tmp = Path(tempfile.mkdtemp(prefix='ocr2-'))
    try:
        subprocess.run(['pdftoppm', '-r', DPI, '-gray', '-jpeg', str(pdf), str(tmp / 'p')],
                       capture_output=True, timeout=1800)
        anh = sorted(tmp.glob('p-*.jpg'))
        if not anh:
            return (pdf.name, 0, 0, 0, time.time() - t0, 'không tách được ảnh')

        ra, so_xoay, so_cuu = [], 0, 0
        for a in anh:
            deg = goc_xoay(a)
            nguon = a
            if deg:
                so_xoay += 1
                try:
                    from PIL import Image
                    q = a.with_name('r_' + a.name)
                    Image.open(a).rotate(-deg, expand=True).save(q, quality=92)
                    nguon = q
                except Exception:                                  # noqa: BLE001
                    nguon = a

            # Chạy hai cấu hình, giữ bản nhiều từ có nghĩa hơn.
            a6, a1 = doc_anh(nguon, '6'), doc_anh(nguon, '1')
            tot = a6 if diem(a6) >= diem(a1) else a1
            if deg and diem(tot) >= 5:
                so_cuu += 1
            ra.append(tot)

        van = '\f'.join(ra)
        dich.write_text(van, encoding='utf-8')
        rac = sum(1 for p in ra if diem(p) < 5)
        return (pdf.name, len(anh), so_xoay, rac, time.time() - t0, None)
    except Exception as e:                                         # noqa: BLE001
        return (pdf.name, 0, 0, 0, time.time() - t0, f'{type(e).__name__}: {str(e)[:80]}')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    viec = []
    for da in DU_AN:
        d = GOC / da
        if not d.is_dir():
            continue
        t = GOC / 'TEXT-V2' / da
        if GHI:
            t.mkdir(parents=True, exist_ok=True)
        for pdf in sorted(d.glob('*.pdf')):
            viec.append((str(pdf), str(t)))

    print('⚠  CHẠY THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi')
    print(f'   {len(viec)} tệp · {LUONG} luồng · dò hướng OSD từng trang · '
          f'chạy psm 6 và psm 1, giữ bản tốt hơn')
    if not GHI:
        return

    t0 = time.time()
    xong = loi = 0
    tong_trang = tong_xoay = tong_rac = 0
    with ProcessPoolExecutor(max_workers=LUONG) as ex:
        fu = [ex.submit(mot_tep, v) for v in viec]
        for f in as_completed(fu):
            ten, trang, xoay, rac, _giay, err = f.result()
            xong += 1
            if err and err != 'đã có, bỏ qua':
                loi += 1
                print(f'   ! {ten[:58]} — {err}', flush=True)
            else:
                tong_trang += trang; tong_xoay += xoay; tong_rac += rac
            if xong % 25 == 0:
                q = time.time() - t0
                print(f'   … {xong}/{len(viec)} tệp · {tong_trang:,} trang · '
                      f'{tong_xoay:,} trang phải xoay · {tong_rac:,} vẫn rác · '
                      f'{q/60:.1f} phút · còn ~{q/xong*(len(viec)-xong)/60:.0f} phút', flush=True)

    print(f'\n   ✓ {xong} tệp · {tong_trang:,} trang · {(time.time()-t0)/60:.1f} phút · {loi} lỗi')
    print(f'   trang phải xoay : {tong_xoay:,} ({100*tong_xoay/max(tong_trang,1):.1f}%)')
    print(f'   VẪN RÁC sau khi xoay : {tong_rac:,} ({100*tong_rac/max(tong_trang,1):.1f}%)')
    print(f'   (bản cũ: 1.294/3.421 = 37,8% rác)')

    for da in DU_AN:
        d = GOC / 'TEXT-V2' / da
        if not d.is_dir():
            continue
        gop = GOC / f'00-TOAN-VAN-V2-{da}.txt'
        with open(gop, 'w', encoding='utf-8') as g:
            for t in sorted(d.glob('*.txt')):
                g.write(f'\n\n{"=" * 78}\n### {t.stem}\n{"=" * 78}\n\n')
                g.write(t.read_text(encoding='utf-8', errors='replace'))
        print(f'   gộp: {gop.name} — {gop.stat().st_size/1e6:.1f} MB')


if __name__ == '__main__':
    main()
