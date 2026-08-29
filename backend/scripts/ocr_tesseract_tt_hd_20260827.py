#!/usr/bin/env python3
"""
ocr_tesseract_tt_hd_20260827.py — bóc 80 tệp hoá đơn / hồ sơ thanh toán còn lại.

VÌ SAO DÙNG TESSERACT CHỨ KHÔNG DÙNG PADDLE
Đo trên chính 665 trang này:
    paddle    77 giây/trang  → 14,2 GIỜ, ăn trọn CPU
    tesseract  1,5 giây/trang → 17 phút
Ngày 27/08/2026 tôi cho chạy hai tiến trình paddle song song và LÀM SẬP MÁY anh Hưng.
OCRP đã ghi luật từ trước, ngay trong tham số của bulk_local.py: `--workers` mặc định 1,
kèm chú thích "only safe for tesseract/pdfplumber, NOT paddle".

Bậc rẻ trước, theo đúng thiết kế của OCRP:
    pdfplumber/PyMuPDF → chữ nhúng      ~0 giây      ← ĐÃ XONG: 55/143 tệp
    tesseract          → scan chữ rõ    1,5 giây/trang ← BỘ NÀY
    paddle             → bảng phức tạp  77 giây/trang  ← chỉ để VỚT, có --max

GIỮ TOẠ ĐỘ TỪNG TỪ. Hoá đơn và biên bản đều là bảng; vứt toạ độ đi thì bảng vỡ thành
mảnh rời, không biết số nào thuộc cột nào — đúng lỗi đã khiến bộ bóc regex trước chỉ
xác định được nhà cung cấp 19/153 phiếu.

KHÔNG đoán, không điền thay. Ô nào máy đọc không chắc thì giữ nguyên độ tin (conf) để
bước soát sau còn biết chỗ nào cần người xem lại.

    python3 ocr_tesseract_tt_hd_20260827.py --danh-sach <tsv> --ra <ndjson>
    python3 ocr_tesseract_tt_hd_20260827.py --thu <đường-dẫn.pdf>
"""
import argparse, json, os, signal, sys, tempfile, time
from pathlib import Path

# ─── GIỮ MÁY CÒN THỞ ĐƯỢC ────────────────────────────────────────────────────
# Bốn lớp chặn, mất lớp nào cũng có thể sập lại. Xem ghi chú đầy đủ ở
# ocr_bang_msdt_20260826.py — cùng một luật, cùng một khoá.
SO_NHAN = os.cpu_count() or 8
LUONG = max(1, min(4, SO_NHAN // 4))          # 14 nhân → 3 luồng
for _b in ('OMP_NUM_THREADS', 'MKL_NUM_THREADS', 'OPENBLAS_NUM_THREADS',
           'NUMEXPR_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ.setdefault(_b, str(LUONG))
try:
    os.nice(10)                                # nhường việc của anh Hưng
except Exception:
    pass

KHOA = Path(tempfile.gettempdir()) / 'ibshi_ocr_nang.lock'

def giu_khoa():
    """Chỉ cho MỘT tiến trình đọc nặng chạy tại một thời điểm."""
    try:
        fd = os.open(str(KHOA), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        try:
            pid = int(KHOA.read_text().strip() or 0)
            os.kill(pid, 0)                    # còn sống thật
        except (ValueError, ProcessLookupError, PermissionError, OSError):
            KHOA.unlink(missing_ok=True)       # khoá mồ côi, dọn rồi lấy lại
            return giu_khoa()
        print(f'✗ Đã có tiến trình đọc nặng chạy (pid {pid}). Dừng.', file=sys.stderr)
        sys.exit(3)
    os.write(fd, str(os.getpid()).encode())
    os.close(fd)

def tha_khoa():
    try:
        if KHOA.exists() and KHOA.read_text().strip() == str(os.getpid()):
            KHOA.unlink()
    except Exception:
        pass

def cho_may_ha_tai(nguong_moi_nhan=1.5, cho_toi_da=600):
    """Tải máy cao thì ĐỨNG CHỜ, không chạy bất chấp."""
    nguong = nguong_moi_nhan * SO_NHAN
    het = time.time() + cho_toi_da
    while time.time() < het:
        tai = os.getloadavg()[0]
        if tai < nguong:
            return True
        print(f'  … tải máy {tai:.1f} > {nguong:.1f}, chờ 20 giây', flush=True)
        time.sleep(20)
    print(f'  ! chờ quá {cho_toi_da} giây mà tải vẫn cao — dừng để khỏi sập máy',
          file=sys.stderr, flush=True)
    return False

class QuaGio(Exception):
    pass

def _chuong(signum, frame):
    raise QuaGio()

# ─── ĐỌC ─────────────────────────────────────────────────────────────────────
import pytesseract
from pdf2image import convert_from_path
from pytesseract import Output

def doc_mot_trang(anh, han_trang):
    """Trả về (chữ, danh sách từ kèm toạ độ). Giữ conf để biết chỗ nào yếu."""
    d = pytesseract.image_to_data(anh, lang='vie+eng', output_type=Output.DICT,
                                  config='--oem 1 --psm 6', timeout=han_trang)
    tu = []
    for i, s in enumerate(d['text']):
        s = (s or '').strip()
        if not s:
            continue
        c = float(d['conf'][i])
        if c < 0:
            continue
        tu.append({'t': s, 'x': d['left'][i], 'y': d['top'][i],
                   'r': d['left'][i] + d['width'][i], 'b': d['top'][i] + d['height'][i],
                   'c': round(c, 1)})
    # dựng lại dòng theo block/par/line của tesseract, đúng thứ tự đọc
    dong, khoa_truoc, dem = [], None, []
    for i, s in enumerate(d['text']):
        s = (s or '').strip()
        if not s:
            continue
        k = (d['block_num'][i], d['par_num'][i], d['line_num'][i])
        if k != khoa_truoc and dem:
            dong.append(' '.join(dem)); dem = []
        khoa_truoc = k
        dem.append(s)
    if dem:
        dong.append(' '.join(dem))
    return '\n'.join(dong), tu

def doc_mot_tep(duong_dan, dpi, han_giay, han_trang):
    t0 = time.time()
    p = Path(duong_dan)
    kq = {'tep': str(p), 'ten': p.name, 'may': 'tesseract-vie+eng', 'dpi': dpi,
          'trang': [], 'loi': None}
    signal.signal(signal.SIGALRM, _chuong)
    signal.alarm(han_giay)
    try:
        import subprocess
        so_trang = 0
        try:
            r = subprocess.run(['pdfinfo', str(p)], capture_output=True, text=True, timeout=30)
            for d in r.stdout.splitlines():
                if d.startswith('Pages:'):
                    so_trang = int(d.split()[1]); break
        except Exception:
            pass
        if not so_trang:
            raise RuntimeError('không đọc được số trang')
        for n in range(1, so_trang + 1):
            # render TỪNG trang — dựng cả tệp 41 trang ở 300 dpi là ngốn bộ nhớ vô ích
            anh = convert_from_path(str(p), dpi=dpi, first_page=n, last_page=n)[0]
            chu, tu = doc_mot_trang(anh, han_trang)
            del anh
            kq['trang'].append({'so': n, 'chu': chu, 'o_tho': tu})
    except QuaGio:
        kq['loi'] = f'quá {han_giay} giây'
    except Exception as e:
        kq['loi'] = f'{type(e).__name__}: {e}'
    finally:
        signal.alarm(0)
    kq['giay'] = round(time.time() - t0, 1)
    kq['so_ky_tu'] = sum(len(t['chu']) for t in kq['trang'])
    return kq

# ─── CHẠY ────────────────────────────────────────────────────────────────────
def main():
    a = argparse.ArgumentParser()
    a.add_argument('--danh-sach'); a.add_argument('--ra')
    a.add_argument('--thu')
    a.add_argument('--dpi', type=int, default=300)
    a.add_argument('--han-giay', type=int, default=420)     # hạn cho cả tệp
    a.add_argument('--han-trang', type=int, default=90)     # hạn cho một trang
    a.add_argument('--tu', type=int, default=0)
    a.add_argument('--den', type=int, default=0)
    a = a.parse_args()

    if a.thu:
        giu_khoa()
        try:
            kq = doc_mot_tep(a.thu, a.dpi, a.han_giay, a.han_trang)
        finally:
            tha_khoa()
        print(f"{kq['ten']} · {len(kq['trang'])} trang · {kq['giay']}s · "
              f"{kq['so_ky_tu']} ký tự · lỗi={kq['loi']}")
        for t in kq['trang'][:2]:
            print(f"--- trang {t['so']} ---"); print(t['chu'][:1200])
        return

    ds = []
    for d in Path(a.danh_sach).read_text().splitlines():
        if not d.strip():
            continue
        c = d.split('\t')
        ds.append({'loai': c[0], 'du_an': c[1], 'so_trang': int(c[2]), 'tep': c[3]})
    if a.den:
        ds = ds[a.tu:a.den]
    elif a.tu:
        ds = ds[a.tu:]

    ra = Path(a.ra)
    xong = set()
    if ra.exists():                                  # chạy tiếp, không làm lại
        for d in ra.read_text().splitlines():
            try:
                xong.add(json.loads(d)['tep'])
            except Exception:
                pass
    con = [x for x in ds if x['tep'] not in xong]
    tong_trang = sum(x['so_trang'] for x in con)
    print(f'{len(con)}/{len(ds)} tệp cần đọc · {tong_trang} trang · '
          f'{LUONG} luồng · dpi {a.dpi}', flush=True)
    if not con:
        return

    giu_khoa()
    t0, ok, hong, trang_xong = time.time(), 0, 0, 0
    try:
        with ra.open('a') as f:
            for i, x in enumerate(con, 1):
                if i % 5 == 1 and not cho_may_ha_tai():
                    print('DỪNG SỚM vì tải máy cao.', file=sys.stderr); break
                kq = doc_mot_tep(x['tep'], a.dpi, a.han_giay, a.han_trang)
                kq['loai'], kq['du_an'] = x['loai'], x['du_an']
                f.write(json.dumps(kq, ensure_ascii=False) + '\n'); f.flush()
                if kq['loi']:
                    hong += 1
                else:
                    ok += 1
                trang_xong += len(kq['trang'])
                troi = time.time() - t0
                con_lai = tong_trang - trang_xong
                nhip = troi / max(trang_xong, 1)
                print(f"[{i}/{len(con)}] {kq['ten'][:58]:58} "
                      f"{len(kq['trang']):2}tr {kq['giay']:6.1f}s "
                      f"{kq['so_ky_tu']:6}kt {'LỖI: '+str(kq['loi']) if kq['loi'] else ''}"
                      f" · còn ~{con_lai*nhip/60:.0f} phút", flush=True)
    finally:
        tha_khoa()
    print(f'\nxong {ok} · hỏng {hong} · {trang_xong} trang · '
          f'{(time.time()-t0)/60:.1f} phút', flush=True)

if __name__ == '__main__':
    main()
