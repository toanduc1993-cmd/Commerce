#!/usr/bin/env python3
"""
xuat_excel_bao_cao_20260828.py — chuyển hai báo cáo TSV sang Excel có định dạng.

Anh Hưng 28/08/2026: "Chuyển sang định dạng Excel cho anh."

Mỗi tệp gồm hai trang:
  · TỔNG HỢP — số đã tính sẵn. KHÔNG dùng công thức: máy không có LibreOffice nên
    không chạy được bước tính-lại-và-kiểm-lỗi, mà openpyxl ghi công thức không kèm giá
    trị. Đây cũng là báo cáo tĩnh, không phải mô hình có đầu vào thay đổi.
  · CHI TIẾT — đóng băng dòng tiêu đề, bật bộ lọc, tô màu theo mức tin.
"""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
CHU = 'Arial'
DAU_NEN = PatternFill('solid', fgColor='1B365D')
VIEN = Border(*[Side('thin', color='D6DEE8')] * 4)

# Tô theo MỨC TIN / LOẠI PHIẾU — xanh = dùng được ngay, vàng = cần soát, xám = phải đi tìm
TO = {'A': 'E8F5EC', 'B': 'FFF6E0', 'C': 'F2F4F7',
      'PR DỰ ÁN / TIÊU HAO': 'E8F0FA', 'PR THIẾT KẾ': 'F7F7F7'}

def doc(f):
    d = [x.split('\t') for x in (TM / f).read_text().rstrip('\n').split('\n')]
    return d[0], d[1:]

def dung(ten_tep, dau, hang, cot_khoa, rong, xuong_dong, tom_tat):
    wb = Workbook()

    # ── trang TỔNG HỢP ───────────────────────────────────────────────────────
    ws = wb.active; ws.title = 'TỔNG HỢP'
    ws['A1'] = tom_tat['tieu_de']
    ws['A1'].font = Font(CHU, size=15, bold=True, color='1B365D')
    ws['A2'] = tom_tat['ghi_chu']
    ws['A2'].font = Font(CHU, size=10, italic=True, color='5A6B80')
    ws['A4'] = 'MỤC'; ws['B4'] = 'SỐ LƯỢNG'
    for o in ('A4', 'B4'):
        ws[o].font = Font(CHU, bold=True, color='FFFFFF'); ws[o].fill = DAU_NEN
    r = 5
    n_hang = len(hang)
    for nhan, dieu_kien in tom_tat['dem']:
        ws[f'A{r}'] = nhan
        # SỐ ĐÃ TÍNH, không dùng công thức. Hai lý do:
        #  1. Máy này KHÔNG có LibreOffice nên không chạy được bước tính-lại-và-kiểm-lỗi.
        #     openpyxl ghi công thức dưới dạng chuỗi, KHÔNG kèm giá trị; chưa mở bằng
        #     Excel thì mọi trình xem khác đọc ra ô rỗng. Giao thứ chưa kiểm được là sai.
        #  2. Đây là báo cáo TĨNH — ảnh chụp kết quả bóc ngày 28/08, không phải mô hình
        #     có đầu vào thay đổi. Mà COUNTIF cũng KHÔNG đổi theo bộ lọc của Excel,
        #     nên công thức ở đây chẳng mang lại gì ngoài rủi ro.
        ws[f'B{r}'] = (sum(1 for x in hang if x[cot_khoa] == dieu_kien)
                       if dieu_kien else n_hang)
        ws[f'A{r}'].font = Font(CHU, size=11); ws[f'B{r}'].font = Font(CHU, size=11, bold=True)
        ws[f'B{r}'].alignment = Alignment(horizontal='right')
        r += 1
    ws[f'A{r+1}'] = 'CẦN TÌM BỔ SUNG — đếm trên cột "THIẾU GÌ"'
    ws[f'A{r+1}'].font = Font(CHU, size=11, bold=True, color='B3261E')
    r += 2
    j_thieu = dau.index('THIẾU GÌ — CẦN TÌM BỔ SUNG')
    for nhan, tim in tom_tat['thieu']:
        ws[f'A{r}'] = nhan
        ws[f'B{r}'] = sum(1 for x in hang if tim.lower() in x[j_thieu].lower())
        ws[f'A{r}'].font = Font(CHU, size=11); ws[f'B{r}'].font = Font(CHU, size=11, bold=True, color='B3261E')
        ws[f'B{r}'].alignment = Alignment(horizontal='right')
        r += 1
    ws.column_dimensions['A'].width = 62; ws.column_dimensions['B'].width = 12
    ws.sheet_view.showGridLines = False

    # ── trang CHI TIẾT ───────────────────────────────────────────────────────
    d = wb.create_sheet('CHI TIẾT')
    for j, h in enumerate(dau, 1):
        c = d.cell(1, j, h)
        c.font = Font(CHU, bold=True, color='FFFFFF', size=10)
        c.fill = DAU_NEN
        c.alignment = Alignment(vertical='center', wrap_text=True)
        c.border = VIEN
    for i, row in enumerate(hang, 2):
        nen = TO.get(row[cot_khoa])
        for j, v in enumerate(row, 1):
            c = d.cell(i, j, v)
            c.font = Font(CHU, size=10)
            c.border = VIEN
            c.alignment = Alignment(vertical='top',
                                    wrap_text=(dau[j-1] in xuong_dong))
            if nen: c.fill = PatternFill('solid', fgColor=nen)
    for j, h in enumerate(dau, 1):
        d.column_dimensions[get_column_letter(j)].width = rong.get(h, 14)
    d.row_dimensions[1].height = 34
    d.freeze_panes = 'B2'                                   # giữ tiêu đề VÀ cột đầu
    d.auto_filter.ref = f'A1:{get_column_letter(len(dau))}{len(hang)+1}'
    wb.save(TM / ten_tep)
    print(f'  ✓ {ten_tep}  ({len(hang)} dòng · {len(dau)} cột)')

# ── HỢP ĐỒNG ─────────────────────────────────────────────────────────────────
dau, hang = doc('BAO-CAO-HOP-DONG.tsv')
dung('BAO-CAO-HOP-DONG.xlsx', dau, hang, dau.index('MỨC TIN'),
     {'MỨC TIN': 9, 'SỐ HỢP ĐỒNG': 26, 'NGÀY KÝ': 11, 'MST': 13, 'TỔNG TIỀN': 16,
      'SỐ↔CHỮ': 15, 'DÒNG HÀNG': 10, 'DÒNG ĐÃ KIỂM': 12, 'CÓ GÌ': 40,
      'THIẾU GÌ — CẦN TÌM BỔ SUNG': 62, 'TRANG': 8, 'NGUỒN': 15,
      'TÊN TỆP': 46, 'ĐƯỜNG DẪN': 60},
     {'CÓ GÌ', 'THIẾU GÌ — CẦN TÌM BỔ SUNG', 'TÊN TỆP'},
     {'tieu_de': 'BÁO CÁO 113 HỢP ĐỒNG — rổ 01-HOP-DONG của chị Ngần',
      'ghi_chu': 'Bóc ngày 28/08/2026. Mức A dùng được ngay · B cần soát · C phải tìm bản đầy đủ. '
                 'Cột cuối là đường dẫn tệp gốc. Số ở trang này chốt lúc bóc, không tự đổi theo bộ lọc.',
      'dem': [('Tổng số hợp đồng', None),
              ('MỨC A — cộng dòng ra đúng tổng chứng từ', 'A'),
              ('MỨC B — dòng qua phép nhân, chưa có tổng để đối', 'B'),
              ('MỨC C — chỉ nạp được phần đầu', 'C')],
      'thieu': [('không có bảng hàng hoá → cần bản hợp đồng đầy đủ', 'không có bảng hàng hoá'),
                ('cộng dòng lệch tổng → OCR sai chữ số', 'cộng dòng LỆCH tổng'),
                ('tổng bằng số khác tổng bằng chữ', 'tổng bằng SỐ khác'),
                ('không đọc được tổng tiền', 'không đọc được tổng'),
                ('thiếu MST bên bán', 'không có MST'),
                ('thiếu số hợp đồng', 'không có số hợp đồng'),
                ('thiếu ngày ký', 'không có ngày ký')]})

# ── PR ───────────────────────────────────────────────────────────────────────
dau, hang = doc('BAO-CAO-PR.tsv')
dung('BAO-CAO-PR.xlsx', dau, hang, dau.index('LOẠI PHIẾU'),
     {'LOẠI PHIẾU': 20, 'DỰ ÁN': 9, 'TÊN TỆP EXCEL GỐC — ĐI XIN BẢN NÀY': 52, 'MÃ DỰ ÁN TRONG PHIẾU': 22, 'SỐ HIỆU TÀI LIỆU': 22,
      'HẠNG MỤC': 30, 'MÃ VẬT TƯ BÓC ĐƯỢC': 34, 'SỐ MÃ KHỚP SỔ': 11, 'TÊN TRONG SỔ': 40,
      'SỐ MÃ THIẾT KẾ': 11, 'CÓ GÌ': 36, 'THIẾU GÌ — CẦN TÌM BỔ SUNG': 66,
      'KÝ TỰ': 9, 'TRANG': 8, 'NGUỒN': 20, 'TÊN TỆP': 46, 'ĐƯỜNG DẪN': 60},
     {'CÓ GÌ', 'THIẾU GÌ — CẦN TÌM BỔ SUNG', 'TÊN TỆP', 'TÊN TRONG SỔ', 'HẠNG MỤC',
      'TÊN TỆP EXCEL GỐC — ĐI XIN BẢN NÀY'},
     {'tieu_de': 'BÁO CÁO 177 PHIẾU PR — rổ 04-YEU-CAU-MUA-PR của chị Ngần',
      'ghi_chu': 'Bóc ngày 28/08/2026. PR THIẾT KẾ đã có trong sổ; PR DỰ ÁN / TIÊU HAO '
                 '(sơn, que hàn, giẻ lau) là phần chưa có.',
      'dem': [('Tổng số phiếu', None),
              ('PR DỰ ÁN / TIÊU HAO — phần chưa có trong sổ', 'PR DỰ ÁN / TIÊU HAO'),
              ('PR THIẾT KẾ — đã có 995 dòng trong sổ', 'PR THIẾT KẾ')],
      'thieu': [('không bóc được mã vật tư nào → CẦN BẢN EXCEL / SCAN RÕ HƠN', 'KHÔNG BÓC ĐƯỢC MÃ'),
                ('không có số lượng — ô số là chữ VIẾT TAY', 'KHÔNG CÓ SỐ LƯỢNG'),
                ('bản scan mờ, chữ ra rất ít', 'bản scan mờ'),
                ('mã bóc được nhưng không khớp sổ', 'KHÔNG khớp sổ'),
                ('không đọc được mã dự án trong phiếu', 'không đọc được mã dự án')]})
