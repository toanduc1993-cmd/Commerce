/**
 * contractController.js
 *
 * Module 4 (Quản Lý Hợp Đồng) — Aggregate ContractDetail records into
 * "Contract" entries (group by contractNo) cho dễ quản lý.
 *
 * Endpoints:
 *   GET  /api/v1/contracts                  — List contracts (group by contractNo)
 *   GET  /api/v1/contracts/:contractNo      — Detail of 1 contract (with line items)
 */

const prisma = require('../lib/prisma');

async function listContracts(req, res, next) {
  try {
    const { projectCode, vendor, type, status } = req.query;

    const where = {
      contractNo: { not: null },
    };
    if (vendor) where.vendorName = { contains: vendor, mode: 'insensitive' };
    if (type) where.contractType = type;
    if (status) where.status = status;
    if (projectCode) {
      const p = await prisma.project.findFirst({ where: { code: projectCode } });
      if (p) {
        where.prDetail = { pr: { projectId: p.id } };
      }
    }

    const contracts = await prisma.contractDetail.findMany({
      where,
      orderBy: [{ contractDate: 'desc' }, { contractNo: 'asc' }],
      include: {
        prDetail: {
          select: {
            itemCode: true,
            itemName: true,
            uom: true,
            pr: {
              select: {
                prRef: true,
                project: { select: { code: true, name: true } },
              },
            },
          },
        },
        inspections: true,
      },
    });

    // Group by contractNo + vendorName + contractType
    const groupedMap = new Map();
    for (const c of contracts) {
      const key = `${c.contractNo}|${c.vendorName || ''}|${c.contractType}`;
      if (!groupedMap.has(key)) {
        groupedMap.set(key, {
          contractNo: c.contractNo,
          vendorName: c.vendorName,
          vendorCountry: c.vendorCountry,
          contractType: c.contractType,
          contractDate: c.contractDate,
          currency: c.currency,
          status: c.status,
          // IMP-specific
          importLCDate: c.importLCDate,
          exportPort: c.exportPort,
          cifDate: c.cifDate,
          paymentDate: c.paymentDate,
          customsDate: c.customsDate,
          arrivedDate: c.arrivedDate,
          qcInvitationDate: c.qcInvitationDate,
          handoverToProductDate: c.handoverToProductDate,
          // Aggregates
          totalQty: 0,
          totalWeight: 0,
          totalNoVAT: 0,
          totalWithVAT: 0,
          itemCount: 0,
          inspectionCount: 0,
          projectCodes: new Set(),
          lineItems: [],
        });
      }
      const g = groupedMap.get(key);
      g.totalQty += c.contractQty || 0;
      g.totalWeight += c.contractWeight || 0;
      g.totalNoVAT += c.totalNoVAT || 0;
      g.totalWithVAT += c.totalWithVAT || 0;
      g.itemCount++;
      g.inspectionCount += c.inspections.length;
      // 27/08/2026 — TRƯỚC ĐÂY chỉ lấy mã dự án qua chuỗi khoá ngoại prDetail → pr →
      // project. Hợp đồng bóc từ bản scan KHÔNG nối được vào dòng PR (prDetailId rỗng)
      // nên cột "Dự án" trên màn Hợp đồng bỏ trống cả 96 hợp đồng, dù ContractDetail
      // .projectCode đã có đủ 584/584 dòng. Chính lược đồ ghi rõ cột đó sinh ra cho
      // trường hợp này: "projectCode — link logic, không FK".
      // Ưu tiên khoá ngoại (chắc chắn hơn), thiếu thì mới dùng cột chép sẵn.
      if (c.prDetail?.pr?.project?.code) g.projectCodes.add(c.prDetail.pr.project.code);
      else if (c.projectCode) {
        // một hợp đồng có thể phục vụ nhiều dự án, chứng từ ghi ngăn cách bằng dấu phẩy
        String(c.projectCode).split(',').map((x) => x.trim()).filter(Boolean)
          .forEach((x) => g.projectCodes.add(x));
      }
      g.lineItems.push({
        id: c.id,
        // 27/08/2026 — LÙI VỀ TRƯỜNG CỦA CHÍNH HỢP ĐỒNG khi chưa nối được dòng PR.
        // Trước đây chỉ đọc qua c.prDetail, mà prDetailId đang 0/584 (hợp đồng nạp từ
        // OCR không có đường nối ngược về PR), nên cột "Mã VT" và "Tên" luôn hiện "—"
        // dù chứng từ có ghi tên hàng. Ưu tiên vẫn là dòng PR — đó mới là mã chính
        // thức; trường của hợp đồng chỉ là chữ chép từ chứng từ, dùng khi chưa nối.
        itemCode: c.prDetail?.itemCode || c.itemCode || null,
        itemName: c.prDetail?.itemName || c.itemName || null,
        uom: c.prDetail?.uom || c.uom || null,
        // Cho giao diện biết tên này lấy từ đâu, để không nhầm chữ trên chứng từ với
        // mã đã chuẩn hoá trong danh mục vật tư.
        nguonTen: c.prDetail?.itemName ? 'PR' : (c.itemName ? 'HỢP ĐỒNG' : null),
        actualProfile: c.actualProfile,
        actualGrade: c.actualGrade,
        contractQty: c.contractQty,
        contractWeight: c.contractWeight,
        unitPriceNoVAT: c.unitPriceNoVAT,
        totalNoVAT: c.totalNoVAT,
        deliveredQty: c.deliveredQty,
        deliveredWeight: c.deliveredWeight,
        inspectionCount: c.inspections.length,
      });
    }

    const data = Array.from(groupedMap.values()).map((g) => ({
      ...g,
      projectCodes: Array.from(g.projectCodes),
    }));

    res.json({ success: true, data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function getContractDetail(req, res, next) {
  try {
    const { contractNo } = req.params;
    const items = await prisma.contractDetail.findMany({
      where: { contractNo: decodeURIComponent(contractNo) },
      include: {
        prDetail: {
          select: {
            itemCode: true,
            itemName: true,
            profile: true,
            grade: true,
            uom: true,
            unitWeight: true,
            reqQty: true,
            pr: {
              select: {
                prRef: true,
                project: { select: { code: true, name: true } },
              },
            },
          },
        },
        inspections: true,
      },
    });

    if (items.length === 0)
      return res.status(404).json({ success: false, error: 'Contract not found' });

    res.json({ success: true, data: items });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listContracts,
  getContractDetail,
};
