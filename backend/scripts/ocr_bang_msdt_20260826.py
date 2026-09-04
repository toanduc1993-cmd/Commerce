#!/usr/bin/env python3
"""
ocr_bang_msdt_20260826.py — đọc BẢNG trong phiếu Giải trình MSDT, chạy hoàn toàn cục bộ.

VÌ SAO PHẢI VIẾT BỘ NÀY
Anh Hưng không bật được thanh toán Gemini; bậc miễn phí chỉ cho 20 lượt/ngày một mô hình
nên 68 phiếu còn lại phải mất 4 ngày. Chuyển hẳn sang máy đọc cục bộ.

Đã đo trên cùng một phiếu (Hạt Garnet, 2.000 kg, tổng 17.400.000 đ):
  · tesseract-vie+eng → đọc được đầu và chân biểu mẫu, MẤT HẲN dòng dữ liệu.
  · paddleocr-vi      → đọc đủ: "Ht Garmet 30/60 · 2,000.00 · 17,400,000 · Nguyên hanh · V"
    (dấu tiếng Việt rụng, nhưng SỐ thì về đủ — mà thứ ta cần chính là số.)

Bộ chạy sẵn có `bulk_local.py` dùng paddle nhưng ở dòng 206 chỉ lấy `rec_texts` rồi VỨT
`rec_polys` đi. Mất toạ độ thì bảng vỡ thành mảnh rời, không biết số nào thuộc cột nào —
đó là lý do bộ bóc regex chỉ xác định được nhà cung cấp trúng thầu 19/153 phiếu (12%).
Bộ này GIỮ toạ độ và dựng lại hàng/cột từ hình học.

CÁCH DỰNG LẠI BẢNG
 1. Gom ô thành HÀNG: sắp theo tâm y, cắt nhóm khi khoảng cách vượt nửa chiều cao chữ.
 2. Tìm HÀNG TIÊU ĐỀ: hàng chứa nhiều nhất các từ khoá cột ("Đơn giá", "Thành tiền",
    "Khối lượng", "ĐVT"…). Mốc x của chính các ô đó thành ranh giới cột.
 3. Gán ô vào cột theo phần CHỒNG LẤN x lớn nhất, không theo tâm — ô số căn phải,
    lấy tâm là lệch sang cột bên cạnh.

KHÔNG đoán, không điền thay: ô nào đọc không ra thì để trống và ghi độ tin của máy đọc,
để bước soát sau còn biết chỗ nào cần người xem lại.

    python3 ocr_bang_msdt_20260826.py --thu <đường-dẫn.pdf>     # xem một tệp
    python3 ocr_bang_msdt_20260826.py --danh-sach <tsv> --ra <ndjson>
"""
import argparse, json, os, re, signal, subprocess, sys, tempfile, time
from pathlib import Path

# ─── GIỮ MÁY CÒN THỞ ĐƯỢC ────────────────────────────────────────────────────
# 27/08/2026 — hôm nay tôi cho chạy HAI tiến trình paddle song song trên máy 14 nhân
# và LÀM SẬP MÁY anh Hưng. OCRP đã ghi luật này từ trước, ngay trong tham số của
# bulk_local.py: `--workers` mặc định 1, kèm chú thích "only safe for tesseract/
# pdfplumber, NOT paddle". Tôi viết bộ chạy mới mà không đọc bộ đã có.
#
# Bốn lớp chặn dưới đây, mất lớp nào cũng có thể sập lại:
#   1. Chặn số luồng — paddle mặc định ăn hết mọi nhân. Chừa lại cho máy thở.
#   2. Nhường quyền ưu tiên — việc nền không được tranh CPU với việc anh đang làm.
#   3. Khoá chống chạy chồng — hai tiến trình paddle là điều đã làm sập máy.
#   4. Dừng khi tải cao — không chạy bất chấp.
SO_NHAN = os.cpu_count() or 8
LUONG = max(1, min(4, SO_NHAN // 4))          # 14 nhân → 3 luồng
for _b in ('OMP_NUM_THREADS', 'MKL_NUM_THREADS', 'OPENBLAS_NUM_THREADS',
           'NUMEXPR_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS', 'FLAGS_paddle_num_threads'):
    os.environ.setdefault(_b, str(LUONG))
os.environ.setdefault('FLAGS_log_level', '4')
try:
    os.nice(10)                                # nhường việc của anh Hưng
except Exception:
    pass

KHOA = Path(tempfile.gettempdir()) / 'ibshi_ocr_nang.lock'

def giu_khoa():
    """Chỉ cho MỘT tiến trình đọc nặng chạy tại một thời điểm."""
    if KHOA.exists():
        try:
            pid = int(KHOA.read_text().strip())
            os.kill(pid, 0)                     # còn sống thật
            print(f'DỪNG: đã có tiến trình OCR nặng đang chạy (PID {pid}).')
            print('      Chờ nó xong, hoặc dừng nó trước. KHÔNG chạy chồng — chạy chồng làm sập máy.')
            sys.exit(2)
        except (ValueError, ProcessLookupError):
            pass                                # khoá mồ côi, lấy lại được
    KHOA.write_text(str(os.getpid()))

def tha_khoa():
    try:
        if KHOA.exists() and KHOA.read_text().strip() == str(os.getpid()):
            KHOA.unlink()
    except Exception:
        pass

def cho_may_ha_tai(nguong_moi_nhan=1.5, cho_toi_da=600):
    """Tải trung bình mỗi nhân vượt ngưỡng thì NGỦ chờ, không chạy bất chấp."""
    da_cho = 0
    while da_cho < cho_toi_da:
        tai = os.getloadavg()[0] / SO_NHAN
        if tai <= nguong_moi_nhan:
            return True
        print(f'   … máy đang tải {tai:.2f}/nhân, chờ 30s', flush=True)
        time.sleep(30); da_cho += 30
    print('   … chờ quá lâu mà tải vẫn cao, vẫn chạy tiếp nhưng báo để biết', flush=True)
    return False
# ─────────────────────────────────────────────────────────────────────────────

VENV = Path('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
            '/IBSHI/mua-hang/02.CONG-CU/ibs-ocr/.venv-ocr/bin/python')

TU_KHOA_COT = ['đơn giá', 'don gia', 'thành tiền', 'thanh tien', 'khối lượng', 'khoi luong',
               'đvt', 'dvt', 'số lượng', 'so luong', 'description', 'profile', 'grade',
               'mác', 'mac vat lieu', 'item', 'phạm vi', 'pham vi', 'lựa chọn', 'lua chon',
               'ghi chú', 'ghi chu', 'chi tiết', 'chi tiet', 'vật tư', 'vat tu']

def khong_dau(s):
    """27/08/2026 — cùng bẫy: Đ/đ là chữ cái riêng, NFD không tách. Không thay tay thì
    mọi từ khoá bắt đầu bằng Đ ("Đơn giá", "ĐVT") đều trượt, hàng tiêu đề nhận kém hẳn."""
    import unicodedata
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()

def pdf_ra_png(pdf, dpi=200, toi_da=12):
    thu_muc = tempfile.mkdtemp(prefix='msdt_')
    subprocess.run(['pdftoppm', '-r', str(dpi), '-png', '-l', str(toi_da), str(pdf),
                    os.path.join(thu_muc, 'tr')], check=True, capture_output=True)
    return sorted(Path(thu_muc).glob('tr*.png'))

def doc_mot_trang(ocr, png):
    """Trả về [(chữ, x0, y0, x1, y1, điểm tin)] — GIỮ toạ độ, khác hẳn bulk_local.py."""
    import numpy as np
    from PIL import Image
    res = ocr.predict(np.array(Image.open(png).convert('RGB')))
    if not res or not res[0]:
        return []
    r = res[0]
    chu = r.get('rec_texts') or []
    poly = r.get('rec_polys') if r.get('rec_polys') is not None else r.get('dt_polys')
    diem = r.get('rec_scores') or [None] * len(chu)
    o = []
    for i, t in enumerate(chu):
        if poly is None or i >= len(poly):
            continue
        p = [[float(a), float(b)] for a, b in poly[i]]
        xs = [q[0] for q in p]; ys = [q[1] for q in p]
        o.append((str(t).strip(), min(xs), min(ys), max(xs), max(ys),
                  float(diem[i]) if i < len(diem) and diem[i] is not None else None))
    return o

def gom_hang(o):
    """Gom ô thành hàng theo tâm y. Ngưỡng = nửa chiều cao chữ trung vị, tối thiểu 6px."""
    if not o:
        return []
    cao = sorted(c[4] - c[2] for c in o)
    nguong = max(6.0, cao[len(cao) // 2] * 0.55)
    o = sorted(o, key=lambda c: (c[2] + c[4]) / 2)
    hang, hien = [], [o[0]]
    for c in o[1:]:
        tam = (c[2] + c[4]) / 2
        tam_truoc = sum((x[2] + x[4]) / 2 for x in hien) / len(hien)
        if abs(tam - tam_truoc) <= nguong:
            hien.append(c)
        else:
            hang.append(sorted(hien, key=lambda x: x[1])); hien = [c]
    hang.append(sorted(hien, key=lambda x: x[1]))
    return hang

def tim_hang_tieu_de(hang):
    """Hàng nào chứa nhiều từ khoá cột nhất thì đó là hàng tiêu đề."""
    tot, diem_tot = None, 0
    for i, h in enumerate(hang[:25]):
        gop = khong_dau(' '.join(c[0] for c in h))
        d = sum(1 for k in TU_KHOA_COT if khong_dau(k) in gop)
        if d > diem_tot:
            tot, diem_tot = i, d
    return tot, diem_tot

def moc_cot(hang_td, x_min, x_max):
    """Ranh giới cột: lấy TRUNG ĐIỂM giữa hai ô tiêu đề liền nhau, và NỚI hai đầu
       ra tận mép trang.

       26/08/2026 — bản đầu lấy thẳng mép ô tiêu đề làm ranh giới. Sai ở chỗ: nhiều
       phiếu MSDT có cụm cột giá của từng nhà cung cấp nằm BÊN PHẢI ô tiêu đề cuối
       cùng đọc được, nên ô giá không chồng lấn với cột nào, hàm gán trả None và số
       tiền bị VỨT LẶNG LẼ. Đối chiếu với bản Gemini trên 17 tệp chỉ còn khớp 36%;
       riêng phiếu 33 (Tam Đa) mất sạch 21/21 số tiền, cột Đơn giá và Thành tiền
       toàn N/A trong khi trên giấy có số.
       Nới ra mép trang thì mọi ô đều rơi vào một cột nào đó, không mất số nữa."""
    o = sorted(hang_td, key=lambda x: x[1])
    tam = [(c[1] + c[3]) / 2 for c in o]
    ranh = [x_min - 1]
    for i in range(len(o) - 1):
        ranh.append((tam[i] + tam[i + 1]) / 2)
    ranh.append(x_max + 1)
    return [(ranh[i], ranh[i + 1], o[i][0]) for i in range(len(o))]

def vao_cot(c, moc):
    """Gán ô vào cột theo phần CHỒNG LẤN x lớn nhất — KHÔNG theo tâm.
       Ô số căn phải, lấy tâm là rơi nhầm sang cột kế bên.
       Ranh giới nay phủ kín bề ngang trang nên luôn tìm được một cột."""
    tot, rong_tot = None, 0
    for j, (x0, x1, _) in enumerate(moc):
        r = min(c[3], x1) - max(c[1], x0)
        if r > rong_tot:
            tot, rong_tot = j, r
    if tot is None:  # ô hẹp hơn 1px hoặc nằm đúng ranh — lấy cột gần tâm nhất
        t = (c[1] + c[3]) / 2
        tot = min(range(len(moc)), key=lambda j: abs(t - (moc[j][0] + moc[j][1]) / 2))
    return tot

def doc_tep(pdf, ocr):
    t0 = time.time()
    pngs = pdf_ra_png(pdf)
    trang = []
    for png in pngs:
        try:
            o = doc_mot_trang(ocr, png)
        finally:
            png.unlink(missing_ok=True)
        if not o:
            continue
        hang = gom_hang(o)
        i_td, diem = tim_hang_tieu_de(hang)
        if i_td is None:
            # 27/08/2026 — nhánh này TRƯỚC ĐÂY chỉ giữ chữ, VỨT toạ độ. Với phiếu MSDT thì
            # hiếm khi rơi vào đây, nhưng hoá đơn và chứng từ thanh toán có bố cục khác
            # hẳn (không có cụm cột "Đơn giá / Thành tiền" của nhiều nhà cung cấp) nên
            # gần như luôn rơi vào đây ⇒ mất sạch hình học, phải OCR lại từ đầu.
            # Giữ ô thô ở MỌI nhánh: OCR là phần đắt nhất, dựng lại cấu trúc là phần rẻ.
            trang.append({'co_bang': False, 'dong': [c[0] for h in hang for c in h],
                          'o_tho': [{'t': c[0], 'x0': round(c[1], 1), 'y0': round(c[2], 1),
                                     'x1': round(c[3], 1), 'y1': round(c[4], 1),
                                     'tin': round(c[5], 3) if c[5] is not None else None} for c in o]})
            continue
        x_min = min(c[1] for c in o)
        x_max = max(c[3] for c in o)
        moc = moc_cot(hang[i_td], x_min, x_max)
        bang = []
        for h in hang[i_td + 1:]:
            o_cot = [''] * len(moc)
            tin = []
            for c in h:
                j = vao_cot(c, moc)
                if j is None:
                    continue
                o_cot[j] = (o_cot[j] + ' ' + c[0]).strip()
                if c[5] is not None:
                    tin.append(c[5])
            if any(o_cot):
                bang.append({'o': o_cot, 'tin': round(sum(tin) / len(tin), 3) if tin else None})
        trang.append({'co_bang': True, 'diem_tieu_de': diem,
                      'cot': [m[2] for m in moc], 'bang': bang,
                      # Giữ Ô THÔ kèm toạ độ. Bản đầu chỉ lưu bảng đã dựng, nên khi
                      # phát hiện cách gán cột sai thì phải OCR lại từ đầu 3,6 tiếng.
                      # Có ô thô thì lần sau chỉnh cách dựng là chạy lại trong vài giây.
                      'o_tho': [{'t': c[0], 'x0': round(c[1], 1), 'y0': round(c[2], 1),
                                 'x1': round(c[3], 1), 'y1': round(c[4], 1),
                                 'tin': round(c[5], 3) if c[5] is not None else None} for c in o]})
    try:
        os.rmdir(pngs[0].parent)
    except Exception:
        pass
    return {'tep': str(pdf), 'ten': os.path.basename(pdf), 'so_trang': len(trang),
            'giay': round(time.time() - t0, 1), 'trang': trang}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--thu')
    ap.add_argument('--danh-sach')
    ap.add_argument('--ra')
    ap.add_argument('--toi-da', type=int, default=999)
    ap.add_argument('--han-giay', type=int, default=420,
                    help='hạn giờ cho MỘT tệp; quá thì bỏ qua, không chặn cả mẻ')
    a = ap.parse_args()

    if not a.thu:
        giu_khoa()                    # chế độ thử một tệp thì khỏi khoá
    print(f'máy {SO_NHAN} nhân · chặn {LUONG} luồng · đã nhường quyền ưu tiên', flush=True)
    from paddleocr import PaddleOCR
    ocr = PaddleOCR(lang='vi', use_doc_orientation_classify=False,
                    use_doc_unwarping=False, use_textline_orientation=False)

    if a.thu:
        kq = doc_tep(Path(a.thu), ocr)
        for t in kq['trang']:
            if not t.get('co_bang'):
                print('  (trang này không thấy hàng tiêu đề)'); continue
            print('CỘT:', ' | '.join(x[:16] for x in t['cot']))
            for d in t['bang'][:30]:
                print('   ', ' | '.join(x[:20] for x in d['o']), f"  ~{d['tin']}")
        print(f"\n{kq['so_trang']} trang · {kq['giay']}s")
        return

    xong = set()
    if a.ra and os.path.exists(a.ra):
        for l in open(a.ra, encoding='utf-8'):
            try: xong.add(json.loads(l)['tep'])
            except Exception: pass
    ds = []
    for l in open(a.danh_sach, encoding='utf-8'):
        p = l.rstrip('\n').split('\t')
        if len(p) == 4 and p[3] not in xong:
            ds.append(p[3])
    print(f'còn {len(ds)} tệp · chạy tối đa {a.toi_da}', flush=True)
    # 27/08/2026 — HẠN GIỜ CHO TỪNG TỆP. Lượt trước treo 3 TIẾNG trên đúng một tệp
    # (145. Giai trinh MSDT Luoi - SHINCHANG, chỉ 0,44 MB) mà CPU vẫn 99%: paddle mắc
    # kẹt, không có hạn giờ nên cả lượt đứng im, 47 tệp còn lại không chạy được.
    # Hết giờ thì ghi nhận là hỏng rồi đi tiếp, KHÔNG để một tệp chặn cả mẻ.
    def het_gio(signum, frame):
        raise TimeoutError(f'quá {a.han_giay}s')

    signal.signal(signal.SIGALRM, het_gio)
    import atexit; atexit.register(tha_khoa)
    for i, p in enumerate(ds[:a.toi_da], 1):
        if i % 5 == 1:
            cho_may_ha_tai()
        try:
            signal.alarm(a.han_giay)
            kq = doc_tep(Path(p), ocr)
            signal.alarm(0)
            with open(a.ra, 'a', encoding='utf-8') as f:
                f.write(json.dumps(kq, ensure_ascii=False) + '\n')
            cd = sum(len(t.get('bang') or []) for t in kq['trang'])
            print(f"  [{i}] {kq['giay']:>5.1f}s · {cd:>3} dòng bảng · {kq['ten'][:54]}", flush=True)
        except Exception as e:
            signal.alarm(0)
            print(f'  [{i}] LỖI {type(e).__name__}: {str(e)[:90]} · {os.path.basename(p)[:44]}', flush=True)

main()
