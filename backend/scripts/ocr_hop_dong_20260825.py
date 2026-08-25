#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ocr_hop_dong_20260825.py — OCR 3.421 TRANG HỢP ĐỒNG 090 + 095

Anh Hưng: "OCR toàn bộ 3.421 trang đi."

CÔNG CỤ (đã kiểm có thật trên máy này)
    pdftoppm 26.04.0 · tesseract 5.5.2 với gói tiếng Việt `vie`
    KHÔNG có ocrmypdf / ghostscript / qpdf → phải tự dựng chuỗi:
    tách trang → OCR từng ảnh → tesseract tự ghép lại thành PDF nhiều trang.

THAM SỐ — CHỌN BẰNG ĐO, KHÔNG THEO MẶC ĐỊNH
Hiệu chuẩn trên 12 trang của 6 hợp đồng lấy ngẫu nhiên, 4 cấu hình:

    cấu hình                ký tự   có dấu  ngày  tiền
    vie                    15.883    2.469    10    40   ← CHỌN
    vie+eng                15.597    1.907    11    41
    vie + tương phản       14.764    2.319    11    36
    vie+eng + tương phản   14.569    1.823    11    37

  · `vie` ĐƠN, không ghép eng — cho nhiều hơn 29% ký tự CÓ DẤU. Thêm eng thì
    số/ngày nhỉnh hơn đúng 1 trên 12 trang (không hệ thống) nhưng chữ hoa mất
    dấu hàng loạt: "CÔNG TY CỔ PHẦN" thành "CONG TY CO PHAN".
  · 300 dpi — 400 dpi không cho thêm chữ mà chậm gấp rưỡi; 200 dpi kém hơn.
  · JPEG xám — nhẹ hơn PNG 4 lần (2,1 MB so với 8,3 MB cho 3 trang) mà OCR ra
    y hệt (6.098 so với 6.100 ký tự).
  · KHÔNG tiền xử lý tương phản — đo được là nó LÀM MẤT chữ (15.883 → 14.764).
  · --psm 6 (khối chữ đều) — sạch hơn psm 3, không đẻ dòng trống.

TỐC ĐỘ ĐO THẬT: 2,28 giây/trang một luồng (tách ảnh 0,13 + OCR 2,16).
3.421 trang → 130 phút một luồng, khoảng 17 phút với 10 luồng.

ĐIỀU KHÔNG HỨA ĐƯỢC
Số hiệu hợp đồng và ngày tháng có DẤU MỘC ĐÈ LÊN vẫn sai. Đã thử cả 4 cấu hình,
không cấu hình nào gỡ được — ví dụ "ngày 25/11/2025" ra "ngày25711/2025". Phần
văn bản in thì tốt, đủ dấu. Muốn chắc số hiệu thì phải đối chiếu mắt với ảnh.

Chạy:
    python3 backend/scripts/ocr_hop_dong_20260825.py            # thử, không ghi
    python3 backend/scripts/ocr_hop_dong_20260825.py --ghi      # chạy thật
    ... --luong 10        # số luồng, mặc định 10
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

GOC = Path.home() / 'Desktop' / 'HOP-DONG-NOTEBOOKLM'
DU_AN = ('090', '095', 'CHUNG-090-095')
GHI = '--ghi' in sys.argv
LUONG = int(sys.argv[sys.argv.index('--luong') + 1]) if '--luong' in sys.argv else 10

DPI = '300'
NGON_NGU = 'vie'
PSM = '6'
# Dưới ngưỡng này thì coi là OCR không ra gì — trang trắng, hoặc scan quá mờ.
NGUONG_KY_TU_MOI_TRANG = 50


def mot_tep(args):
    """Tách trang → OCR → trả (tên, số trang, số ký tự, giây, lỗi)."""
    pdf, thu_muc_txt, thu_muc_pdf = (Path(a) for a in args)
    t0 = time.time()
    dich_txt = thu_muc_txt / (pdf.stem + '.txt')
    dich_pdf = thu_muc_pdf / (pdf.stem + '.pdf')
    # Chạy tiếp được: tệp nào xong rồi thì bỏ qua, không làm lại.
    if dich_txt.exists() and dich_txt.stat().st_size > 0:
        n = len(dich_txt.read_text(encoding='utf-8', errors='replace'))
        return (pdf.name, None, n, 0.0, 'đã có, bỏ qua')

    tmp = Path(tempfile.mkdtemp(prefix='ocr-'))
    try:
        r = subprocess.run(['pdftoppm', '-r', DPI, '-gray', '-jpeg', str(pdf), str(tmp / 'p')],
                           capture_output=True, timeout=1800)
        anh = sorted(tmp.glob('p-*.jpg'))
        if not anh:
            return (pdf.name, 0, 0, time.time() - t0,
                    f'không tách được ảnh: {r.stderr[:120].decode(errors="replace")}')
        ds = tmp / 'ds.txt'
        ds.write_text('\n'.join(str(a) for a in anh), encoding='utf-8')

        ra = tmp / 'ra'
        subprocess.run(['tesseract', str(ds), str(ra), '-l', NGON_NGU, '--psm', PSM,
                        'pdf', 'txt'], capture_output=True, timeout=7200)
        if (ra.with_suffix('.txt')).exists():
            shutil.move(str(ra.with_suffix('.txt')), dich_txt)
        if (ra.with_suffix('.pdf')).exists():
            shutil.move(str(ra.with_suffix('.pdf')), dich_pdf)
        chu = len(dich_txt.read_text(encoding='utf-8', errors='replace')) if dich_txt.exists() else 0
        return (pdf.name, len(anh), chu, time.time() - t0, None)
    except subprocess.TimeoutExpired:
        return (pdf.name, None, 0, time.time() - t0, 'quá giờ')
    except Exception as e:                                  # noqa: BLE001
        return (pdf.name, None, 0, time.time() - t0, f'{type(e).__name__}: {e}')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    viec = []
    for da in DU_AN:
        thu_muc = GOC / da
        if not thu_muc.is_dir():
            continue
        t_txt = GOC / 'TEXT' / da
        t_pdf = GOC / 'PDF-CO-CHU' / da
        if GHI:
            t_txt.mkdir(parents=True, exist_ok=True)
            t_pdf.mkdir(parents=True, exist_ok=True)
        for pdf in sorted(thu_muc.glob('*.pdf')):
            viec.append((str(pdf), str(t_txt), str(t_pdf)))

    print('⚠  CHẠY THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để OCR thật')
    print(f'   {len(viec)} tệp PDF · {LUONG} luồng · {DPI} dpi · -l {NGON_NGU} --psm {PSM}')
    if not GHI:
        print('\n○  Chạy thử — chưa OCR gì.')
        return

    t0 = time.time()
    xong = loi = 0
    tong_trang = tong_chu = 0
    mo_nhat = []
    with ProcessPoolExecutor(max_workers=LUONG) as ex:
        fu = {ex.submit(mot_tep, v): v[0] for v in viec}
        for f in as_completed(fu):
            ten, trang, chu, giay, err = f.result()
            xong += 1
            if err and err != 'đã có, bỏ qua':
                loi += 1
                print(f'   ! {ten[:60]} — {err}')
            else:
                if trang:
                    tong_trang += trang
                tong_chu += chu
                if trang and chu / max(trang, 1) < NGUONG_KY_TU_MOI_TRANG:
                    mo_nhat.append((ten, trang, chu))
            if xong % 25 == 0:
                qua = time.time() - t0
                print(f'   … {xong}/{len(viec)} tệp · {tong_trang:,} trang · '
                      f'{qua/60:.1f} phút · còn ~{qua/xong*(len(viec)-xong)/60:.0f} phút')

    print(f'\n   ✓ {xong} tệp · {tong_trang:,} trang · {tong_chu:,} ký tự · '
          f'{(time.time()-t0)/60:.1f} phút · {loi} lỗi')

    if mo_nhat:
        print(f'\n   ⚠ {len(mo_nhat)} tệp OCR ra RẤT ÍT chữ (<{NGUONG_KY_TU_MOI_TRANG} ký tự/trang) '
              f'— trang trắng hoặc scan quá mờ:')
        for ten, tr, ch in sorted(mo_nhat, key=lambda x: x[2] / max(x[1], 1))[:15]:
            print(f'        {ch/max(tr,1):6.0f} ký tự/trang · {tr:3} trang · {ten[:58]}')

    # Gộp toàn văn theo dự án, để nạp NotebookLM một phát.
    for da in DU_AN:
        d = GOC / 'TEXT' / da
        if not d.is_dir():
            continue
        gop = GOC / f'00-TOAN-VAN-{da}.txt'
        with open(gop, 'w', encoding='utf-8') as g:
            for t in sorted(d.glob('*.txt')):
                g.write(f'\n\n{"=" * 78}\n### {t.stem}\n{"=" * 78}\n\n')
                g.write(t.read_text(encoding='utf-8', errors='replace'))
        print(f'   gộp: {gop.name} — {gop.stat().st_size/1e6:.1f} MB')


if __name__ == '__main__':
    main()
