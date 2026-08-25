/**
 * anhXaNccController.js — Ánh xạ tên NCC trong tracker → mã NCC đã khoá
 *
 * Tên NCC trong tracker của anh Đức là chữ gõ tay ("hOÀNG HÀ" / "HOÀNG HÀ" /
 * "Hoàng Hà" là một người), lại có cột chào CHUNG của 2-3 NCC ("NGỌC HIẾU/APEC").
 * Sổ mã NCC đã khoá — không được cấp mã mới. Nên máy chỉ ĐỀ XUẤT ứng viên,
 * người bấm duyệt.
 *
 * Bảng da_anh_xa_ncc chưa đưa vào Prisma → dùng $queryRaw.
 */
const prisma = require('../lib/prisma');
const { duAnBatBuoc } = require('../lib/duAn');

/** GET /api/v1/anh-xa-ncc?duAn=095 */
async function danhSachAnhXa(req, res, next) {
  try {
    const duAn = String(req.query.duAn || '095');

    const dong = await prisma.$queryRaw`
      SELECT ten_trong_sheet, loai, so_dot, so_dong_gia, ung_vien,
             vendor_codes, trang_thai, nguoi_duyet, duyet_luc, ghi_chu
      FROM da_anh_xa_ncc
      WHERE du_an = ${duAn}
      ORDER BY so_dong_gia DESC, ten_trong_sheet`;

    // Kèm sổ NCC để màn hình cho chọn tay khi máy đề xuất sai/không có.
    const soNcc = await prisma.$queryRaw`
      SELECT code, name, "shortName", "groupCode"
      FROM "Vendor" ORDER BY code`;

    // Tên đã chốt rồi thì mã nào đang được dùng — để cảnh báo gán trùng.
    const tong = dong.reduce(
      (a, d) => {
        a.dong += 1;
        a.dongGia += Number(d.so_dong_gia || 0);
        if (d.trang_thai === 'DA-DUYET') { a.daDuyet += 1; a.dongGiaDaDuyet += Number(d.so_dong_gia || 0); }
        else if (d.trang_thai === 'NGOAI-SO') a.ngoaiSo += 1;
        else a.choDuyet += 1;
        return a;
      },
      { dong: 0, dongGia: 0, daDuyet: 0, choDuyet: 0, ngoaiSo: 0, dongGiaDaDuyet: 0 }
    );

    res.json({
      duAn,
      tong,
      dong: dong.map((d) => ({
        tenTrongSheet: d.ten_trong_sheet,
        loai: d.loai,
        soDot: Number(d.so_dot || 0),
        soDongGia: Number(d.so_dong_gia || 0),
        ungVien: d.ung_vien || [],
        vendorCodes: d.vendor_codes || [],
        trangThai: d.trang_thai,
        nguoiDuyet: d.nguoi_duyet,
        duyetLuc: d.duyet_luc,
        ghiChu: d.ghi_chu,
      })),
      soNcc: soNcc.map((v) => ({
        code: v.code, name: v.name, shortName: v.shortName, groupCode: v.groupCode,
      })),
    });
  } catch (err) { next(err); }
}

/**
 * PATCH /api/v1/anh-xa-ncc
 * body: { duAn, tenTrongSheet, vendorCodes: string[], trangThai, ghiChu }
 *
 * trangThai:
 *   DA-DUYET  — phải kèm ít nhất 1 mã (cột chào chung thì nhiều mã)
 *   NGOAI-SO  — không có trong sổ, trả về DA cấp mã; bắt buộc rỗng mã
 *   CHO-DUYET — bỏ duyệt, trả lại hàng chờ
 */
async function capNhatAnhXa(req, res, next) {
  try {
    const kq = duAnBatBuoc(req.body);
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    const duAn = kq.duAn;
    const ten = String(req.body.tenTrongSheet || '').trim();
    const trangThai = String(req.body.trangThai || '').trim();
    const ghiChu = req.body.ghiChu ? String(req.body.ghiChu) : null;
    let codes = Array.isArray(req.body.vendorCodes) ? req.body.vendorCodes.map(String) : [];

    if (!ten) return res.status(400).json({ error: 'Thiếu tên trong sheet' });
    if (!['DA-DUYET', 'NGOAI-SO', 'CHO-DUYET'].includes(trangThai)) {
      return res.status(400).json({ error: `Trạng thái không hợp lệ: ${trangThai}` });
    }
    if (trangThai !== 'DA-DUYET') codes = [];
    if (trangThai === 'DA-DUYET' && codes.length === 0) {
      return res.status(400).json({ error: 'Duyệt thì phải chọn ít nhất một mã NCC' });
    }

    // Mã phải có thật trong sổ đã khoá — chặn gõ nhầm.
    if (codes.length) {
      const co = await prisma.$queryRaw`
        SELECT code FROM "Vendor" WHERE code = ANY(${codes}::text[])`;
      const thay = new Set(co.map((c) => c.code));
      const thieu = codes.filter((c) => !thay.has(c));
      if (thieu.length) {
        return res.status(400).json({ error: `Mã NCC không có trong sổ: ${thieu.join(', ')}` });
      }
    }

    const nguoi = req.user?.username || req.user?.email || 'khong-ro';
    const updated = await prisma.$executeRaw`
      UPDATE da_anh_xa_ncc
         SET vendor_codes = ${JSON.stringify(codes)}::jsonb,
             trang_thai   = ${trangThai},
             ghi_chu      = ${ghiChu},
             nguoi_duyet  = ${trangThai === 'CHO-DUYET' ? null : nguoi},
             duyet_luc    = ${trangThai === 'CHO-DUYET' ? null : new Date()}
       WHERE du_an = ${duAn} AND ten_trong_sheet = ${ten}`;

    if (!updated) return res.status(404).json({ error: `Không thấy dòng "${ten}"` });
    res.json({ ok: true, tenTrongSheet: ten, trangThai, vendorCodes: codes });
  } catch (err) { next(err); }
}

/**
 * POST /api/v1/anh-xa-ncc/duyet-hang-loat
 * Duyệt mọi dòng CHO-DUYET có đúng một ứng viên đạt ngưỡng điểm.
 * Mặc định 92 điểm = trùng tên gọi tắt/pháp lý sau khi bỏ dấu.
 */
async function duyetHangLoat(req, res, next) {
  try {
    const kq = duAnBatBuoc(req.body);
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    const duAn = kq.duAn;
    const nguong = Number(req.body.nguong ?? 92);
    const nguoi = req.user?.username || req.user?.email || 'khong-ro';

    const dong = await prisma.$queryRaw`
      SELECT ten_trong_sheet, ung_vien FROM da_anh_xa_ncc
      WHERE du_an = ${duAn} AND trang_thai = 'CHO-DUYET' AND loai = 'DON'`;

    const nhan = [];
    for (const d of dong) {
      const uv = d.ung_vien || [];
      if (!uv.length || Number(uv[0].diem) < nguong) continue;
      // Chỉ nhận khi ứng viên đầu bỏ xa ứng viên sau — hoà điểm là mơ hồ, để người quyết.
      if (uv.length > 1 && Number(uv[0].diem) - Number(uv[1].diem) < 6) continue;
      nhan.push({ ten: d.ten_trong_sheet, code: uv[0].code });
    }

    for (const n of nhan) {
      await prisma.$executeRaw`
        UPDATE da_anh_xa_ncc
           SET vendor_codes = ${JSON.stringify([n.code])}::jsonb,
               trang_thai = 'DA-DUYET', nguoi_duyet = ${nguoi}, duyet_luc = ${new Date()}
         WHERE du_an = ${duAn} AND ten_trong_sheet = ${n.ten} AND trang_thai = 'CHO-DUYET'`;
    }
    res.json({ ok: true, soDuyet: nhan.length, chiTiet: nhan });
  } catch (err) { next(err); }
}

module.exports = { danhSachAnhXa, capNhatAnhXa, duyetHangLoat };
