'use client';

import { Suspense, useState, useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  fetchTechThreadsByPR,
  addTechComment,
  updateTechThreadStatus,
  type TechThreadRow,
  type TechThreadsResult,
  type TechCommentItem,
  type PrLineOption,
} from '@/lib/api';
import { AppShell } from '@/components/layout/AppShell';
import { PurchaseHistoryPanel } from '@/components/PurchaseHistoryPanel';
import { useWorkspace } from '@/context/WorkspaceContext';
import { OMaVatTu } from '@/components/OMaVatTu';

const STATUS_CONFIG = {
  PENDING: { label: 'Chưa làm rõ', cls: 'bg-slate-100 text-slate-500', icon: 'pending' },
  IN_DISCUSSION: { label: 'Đang trao đổi', cls: 'bg-violet-100 text-violet-700', icon: 'chat' },
  CLARIFIED: { label: 'Đã làm rõ', cls: 'bg-emerald-100 text-emerald-700', icon: 'check_circle' },
  SUBSTITUTION_REQUESTED: { label: 'Xin chuyển đổi', cls: 'bg-amber-100 text-amber-700', icon: 'swap_horiz' },
  APPROVED: { label: 'Đã duyệt', cls: 'bg-emerald-100 text-emerald-700', icon: 'verified' },
  REJECTED: { label: 'Từ chối', cls: 'bg-red-100 text-red-600', icon: 'cancel' },
};

const COMMENT_TYPE_LABELS: Record<string, string> = {
  QUESTION: 'Câu hỏi',
  ANSWER: 'Trả lời',
  SUBSTITUTION_REQUEST: 'Xin chuyển đổi',
  APPROVAL: 'Duyệt',
  REJECTION: 'Từ chối',
  NOTE: 'Ghi chú',
};

const COMMENT_TYPE_COLORS: Record<string, string> = {
  QUESTION: 'bg-blue-50 text-blue-700 border-blue-200',
  ANSWER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SUBSTITUTION_REQUEST: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVAL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTION: 'bg-red-50 text-red-700 border-red-200',
  NOTE: 'bg-slate-50 text-slate-600 border-slate-200',
};

const ROLE_COLORS: Record<string, string> = {
  MUA_HANG: 'bg-blue-600',
  KY_THUAT: 'bg-violet-600',
  ADMIN: 'bg-slate-700',
  QC: 'bg-emerald-600',
  BOD: 'bg-amber-600',
};

function Avatar({ name, role }: { name: string; role?: string }) {
  const initials = name.split(' ').map((w) => w[0]).slice(-2).join('').toUpperCase();
  const color = ROLE_COLORS[role || ''] || 'bg-slate-500';
  return (
    <div className={`w-7 h-7 rounded-full ${color} flex items-center justify-center text-[11px] font-bold text-white shrink-0`}>
      {initials || '?'}
    </div>
  );
}

function fmtDate(d: string) {
  const dt = new Date(d);
  const now = new Date();
  const diff = (now.getTime() - dt.getTime()) / 1000;
  if (diff < 60) return 'vừa xong';
  if (diff < 3600) return Math.floor(diff / 60) + ' phút trước';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h trước';
  return dt.toLocaleDateString('vi-VN');
}

// ─── TechPanel (slide-in) ─────────────────────────────────────────────────────

interface TechPanelProps {
  row: TechThreadRow;
  onClose: () => void;
  onUpdated: () => void;
}

function TechPanel({ row, onClose, onUpdated }: TechPanelProps) {
  const [newContent, setNewContent] = useState('');
  const [commentType, setCommentType] = useState('NOTE');
  const [threadStatus, setThreadStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 26/08/2026 — trước đây hai khối catch ở đây chỉ ghi '// ignore'. Gọi hỏng thì
  // màn hình không đổi một chữ nào: người dùng bấm Gửi / Duyệt xong tưởng máy chủ
  // đã ghi, trong khi chưa ghi gì. Phải nói ra lỗi thì mới biết đường bấm lại.
  const [loiGui, setLoiGui] = useState<string | null>(null);
  // Khoá riêng cho cặp nút Duyệt / Từ chối trong lúc chờ máy chủ trả lời, để không
  // bắn hai lượt PATCH ngược nhau chỉ vì bấm nhanh tay.
  const [dangDoiTrangThai, setDangDoiTrangThai] = useState(false);

  const handleSubmit = async () => {
    if (!newContent.trim()) return;
    setSubmitting(true);
    setLoiGui(null);
    try {
      await addTechComment(row.prDetailId, {
        content: newContent.trim(),
        commentType,
        threadStatus: threadStatus || undefined,
      });
      setNewContent('');
      setCommentType('NOTE');
      setThreadStatus(null);
      onUpdated();
    } catch (e) {
      // Giữ nguyên nội dung đã gõ — người dùng bấm lại được ngay, không phải gõ lại.
      setLoiGui(e instanceof Error ? e.message : 'Không gửi được trao đổi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (status: string, note?: string) => {
    setDangDoiTrangThai(true);
    try {
      await updateTechThreadStatus(row.prDetailId, { threadStatus: status, note });
      onUpdated();
    } catch (e) {
      toast.error(
        `Không đổi được trạng thái luồng — ${e instanceof Error ? e.message : 'máy chủ không phản hồi'}`,
      );
    } finally {
      setDangDoiTrangThai(false);
    }
  };

  const currentStatus = row.threadStatus;
  const cfg = STATUS_CONFIG[currentStatus as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.PENDING;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/30" onClick={onClose} />
      <div className="w-[480px] bg-white h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-[var(--color-surface-container,#e5eeff)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-caption text-slate-500 uppercase tracking-wide font-medium">Làm rõ kỹ thuật</div>
              <div className="font-semibold text-[var(--color-brand,#002046)] truncate">{row.itemCode}</div>
              <div className="text-body text-slate-600 truncate" title={row.itemName}>{row.itemName}</div>
              <div className="flex items-center gap-3 mt-1.5 text-caption text-slate-500">
                <span>YC: {row.reqQty.toLocaleString()} {row.uom}</span>
                <span>Mua: {row.toBuyQty.toLocaleString()} {row.uom}</span>
                {/* MÁC — luôn in ô mác. PR không ghi mác thì hiện "—", KHÔNG suy đoán
                    và KHÔNG mượn mác của dòng khác. */}
                <span
                  className={`px-1.5 py-0.5 rounded ${row.grade ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-400'}`}
                  title={row.grade ? `Mác: ${row.grade}` : 'PR không ghi mác'}
                >
                  {row.grade || '—'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`flex items-center gap-1 px-2 py-1 rounded text-caption font-medium ${cfg.cls}`}>
                <span className="material-symbols-outlined text-[14px]">{cfg.icon}</span>
                {cfg.label}
              </span>
              <button onClick={onClose} className="p-1.5 rounded hover:bg-slate-200">
                <span className="material-symbols-outlined text-[20px] text-slate-500">close</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick status actions */}
        {currentStatus === 'SUBSTITUTION_REQUESTED' && (
          <div className="px-5 py-3 border-b border-amber-100 bg-amber-50 flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-amber-600">swap_horiz</span>
            <span className="text-caption text-amber-700 flex-1 font-medium">Đang chờ duyệt chuyển đổi vật tư</span>
            <button onClick={() => handleStatusChange('APPROVED', 'Chuyển đổi vật tư được duyệt')}
              disabled={dangDoiTrangThai}
              className="px-3 py-1.5 bg-emerald-600 text-white rounded text-caption font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed">
              {dangDoiTrangThai ? 'Đang ghi…' : 'Duyệt'}
            </button>
            <button onClick={() => handleStatusChange('REJECTED', 'Yêu cầu chuyển đổi bị từ chối')}
              disabled={dangDoiTrangThai}
              className="px-3 py-1.5 bg-red-500 text-white rounded text-caption font-medium hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed">
              Từ chối
            </button>
          </div>
        )}

        {/* Comments */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {row.comments.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 text-slate-300 gap-2">
              <span className="material-symbols-outlined text-[36px]">chat_bubble_outline</span>
              <div className="text-caption">Chưa có trao đổi nào</div>
            </div>
          )}
          {row.comments.map((c: TechCommentItem) => (
            <div key={c.id} className="flex gap-2.5">
              <Avatar name={c.authorName} role={c.authorRole} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="text-caption font-semibold text-slate-800">{c.authorName}</span>
                  <span className={`px-1.5 py-0 rounded border text-[11px] font-medium ${COMMENT_TYPE_COLORS[c.commentType] || 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                    {COMMENT_TYPE_LABELS[c.commentType] || c.commentType}
                  </span>
                  <span className="text-[11px] text-slate-400 ml-auto">{fmtDate(c.createdAt)}</span>
                </div>
                <div className={`p-3 rounded-lg text-body text-slate-700 ${COMMENT_TYPE_COLORS[c.commentType]?.split(' ').slice(0, 1).join('') || 'bg-slate-50'}`}>
                  {c.content}
                </div>
                {c.threadStatus && (
                  <div className="mt-1">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${STATUS_CONFIG[c.threadStatus as keyof typeof STATUS_CONFIG]?.cls || 'bg-slate-100 text-slate-500'}`}>
                      → {STATUS_CONFIG[c.threadStatus as keyof typeof STATUS_CONFIG]?.label || c.threadStatus}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* New comment */}
        <div className="px-5 py-4 border-t border-slate-200 space-y-3">
          {/* Quick tags */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { type: 'QUESTION', label: 'Hỏi kỹ thuật', status: 'IN_DISCUSSION' },
              { type: 'ANSWER', label: 'Trả lời', status: 'CLARIFIED' },
              { type: 'SUBSTITUTION_REQUEST', label: 'Xin chuyển đổi', status: 'SUBSTITUTION_REQUESTED' },
              { type: 'NOTE', label: 'Ghi chú', status: null },
            ].map((q) => (
              <button
                key={q.type}
                onClick={() => { setCommentType(q.type); if (q.status) setThreadStatus(q.status); }}
                className={`px-2.5 py-1 rounded text-caption font-medium border transition-colors ${
                  commentType === q.type
                    ? `${COMMENT_TYPE_COLORS[q.type]} border-current`
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit(); }}
            placeholder="Nhập nội dung trao đổi... (Ctrl+Enter để gửi)"
            rows={3}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-body resize-none focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]/30 focus:border-[var(--color-brand)]"
          />
          {/* 26/08/2026 — dải đỏ ngay dưới ô gõ, giống biểu mẫu 'Gửi yêu cầu' bên dưới.
              Đặt cạnh chỗ vừa bấm để không phải đi tìm lời báo lỗi ở đầu trang. */}
          {loiGui && (
            <div className="px-3 py-2 bg-red-50 rounded-lg text-caption text-red-600">{loiGui}</div>
          )}
          <div className="flex items-center justify-between">
            {threadStatus && (
              <span className={`text-caption px-2 py-0.5 rounded ${STATUS_CONFIG[threadStatus as keyof typeof STATUS_CONFIG]?.cls || 'bg-slate-100 text-slate-500'}`}>
                Chuyển trạng thái → {STATUS_CONFIG[threadStatus as keyof typeof STATUS_CONFIG]?.label}
              </span>
            )}
            <div className="flex gap-2 ml-auto">
              {threadStatus && (
                <button onClick={() => setThreadStatus(null)} className="text-caption text-slate-400 hover:text-slate-600 px-2 py-1">
                  Bỏ chuyển trạng thái
                </button>
              )}
              <button
                onClick={handleSubmit}
                disabled={!newContent.trim() || submitting}
                className="px-4 py-2 bg-[var(--color-brand,#002046)] text-white rounded-lg text-caption font-semibold hover:opacity-90 disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Đang gửi...' : 'Gửi'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── SKU Card ─────────────────────────────────────────────────────────────────

function SkuCard({ row, onOpenPanel, onOpenHistory, onQuickStatus }: {
  row: TechThreadRow;
  onOpenPanel: () => void;
  onOpenHistory: () => void;
  onQuickStatus: (status: string, note: string) => Promise<void>;
}) {
  // 26/08/2026 — khoá riêng từng thẻ trong lúc chờ máy chủ. Hai nút này nằm ngay trên
  // thẻ nên dễ bấm đúp nhất; khoá theo thẻ chứ không khoá cả danh sách để các thẻ khác
  // vẫn dùng được.
  const [dangDoiTrangThai, setDangDoiTrangThai] = useState(false);
  const chayQuickStatus = async (status: string, note: string) => {
    setDangDoiTrangThai(true);
    try {
      await onQuickStatus(status, note);
    } finally {
      setDangDoiTrangThai(false);
    }
  };

  const cfg = STATUS_CONFIG[row.threadStatus as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.PENDING;
  const borderColor = {
    PENDING: 'border-slate-200',
    IN_DISCUSSION: 'border-violet-300',
    CLARIFIED: 'border-emerald-300',
    SUBSTITUTION_REQUESTED: 'border-amber-400',
    APPROVED: 'border-emerald-400',
    REJECTED: 'border-red-300',
  }[row.threadStatus] || 'border-slate-200';

  return (
    <div className={`bg-white rounded-xl border ${borderColor} p-4 hover:shadow-sm transition-shadow`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[var(--color-brand,#002046)]">{row.itemCode}</span>
            {/* 26/08/2026 — thêm mã kho cạnh mã dòng PR. */}
            <OMaVatTu matCode={row.matCode} matCodeMoi={row.matCodeMoi} className="ml-2" />
            <span className={`flex items-center gap-1 px-2 py-0.5 rounded text-caption font-medium ${cfg.cls}`}>
              <span className="material-symbols-outlined text-[12px]">{cfg.icon}</span>
              {cfg.label}
            </span>
            {row.urgency !== 'Normal' && (
              <span className="px-1.5 py-0.5 bg-red-50 text-red-600 rounded text-[11px] font-medium">{row.urgency}</span>
            )}
          </div>
          <div className="text-body text-slate-600 mt-0.5 truncate" title={row.itemName}>{row.itemName}</div>
          <div className="flex items-center gap-3 mt-1 text-caption text-slate-400">
            {row.profile && <span>{row.profile}</span>}
            {/* MÁC — luôn in ô mác. PR không ghi mác thì hiện "—", KHÔNG suy đoán
                và KHÔNG mượn mác của dòng khác. */}
            <span
              className={row.grade ? 'text-blue-600' : 'text-slate-300'}
              title={row.grade ? `Mác: ${row.grade}` : 'PR không ghi mác'}
            >
              {row.grade || '—'}
            </span>
            <span>YC: {row.reqQty.toLocaleString()} {row.uom}</span>
            <span>Mua: {row.toBuyQty.toLocaleString()} {row.uom}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={onOpenHistory} className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-[var(--color-brand)]" title="Lịch sử">
            <span className="material-symbols-outlined text-[16px]">history</span>
          </button>
          <button onClick={onOpenPanel} className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-[var(--color-brand)]" title="Mở thread">
            <span className="material-symbols-outlined text-[16px]">chat</span>
          </button>
        </div>
      </div>

      {/* Latest comment preview */}
      {row.latestComment && (
        <div className="mt-3 pt-3 border-t border-slate-100">
          <div className="flex items-start gap-2">
            <Avatar name={row.latestComment.authorName} role={row.latestComment.authorRole} />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-caption font-semibold text-slate-700">{row.latestComment.authorName}</span>
                <span className="text-[11px] text-slate-400">{fmtDate(row.latestComment.createdAt)}</span>
                <span className="ml-auto text-caption text-slate-400">{row.commentCount} tin nhắn</span>
              </div>
              <div className="text-caption text-slate-500 line-clamp-2 mt-0.5">{row.latestComment.content}</div>
            </div>
          </div>
        </div>
      )}

      {/* Substitution quick-actions */}
      {row.threadStatus === 'SUBSTITUTION_REQUESTED' && (
        <div className="mt-3 pt-3 border-t border-amber-100 flex items-center gap-2">
          <span className="material-symbols-outlined text-[14px] text-amber-600">swap_horiz</span>
          <span className="text-caption text-amber-700 flex-1">Chờ duyệt chuyển đổi vật tư</span>
          <button onClick={() => chayQuickStatus('APPROVED', 'Chuyển đổi vật tư được duyệt')}
            disabled={dangDoiTrangThai}
            className="px-3 py-1 bg-emerald-600 text-white rounded text-[11px] font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed">
            {dangDoiTrangThai ? 'Đang ghi…' : 'Duyệt'}
          </button>
          <button onClick={() => chayQuickStatus('REJECTED', 'Yêu cầu chuyển đổi bị từ chối')}
            disabled={dangDoiTrangThai}
            className="px-3 py-1 bg-red-500 text-white rounded text-[11px] font-medium hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed">
            Từ chối
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Biểu mẫu nêu yêu cầu làm rõ ──────────────────────────────────────────────
// Bắt buộc đi kèm việc lọc danh sách, KHÔNG phải phần trang trí. Sau khi màn 1c chỉ
// còn hiện dòng đã có yêu cầu, đây là đường DUY NHẤT tạo được yêu cầu mới — bỏ nó
// thì màn hình trống vĩnh viễn.

function BieuMauNeuYeuCau({
  prLines, daCoYeuCau, onCreated,
}: {
  prLines: PrLineOption[];
  daCoYeuCau: Set<string>;
  onCreated: () => Promise<void>;
}) {
  const [mo, setMo] = useState(false);
  const [tim, setTim] = useState('');
  const [chon, setChon] = useState<PrLineOption | null>(null);
  const [loai, setLoai] = useState('QUESTION');
  const [noiDung, setNoiDung] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);

  const conLai = useMemo(
    () => prLines.filter((l) => !daCoYeuCau.has(l.id)),
    [prLines, daCoYeuCau],
  );
  const ketQua = useMemo(() => {
    const s = tim.trim().toLowerCase();
    const nguon = s
      ? conLai.filter((l) => l.itemCode.toLowerCase().includes(s) || l.itemName.toLowerCase().includes(s))
      : conLai;
    return nguon.slice(0, 50);
  }, [conLai, tim]);

  const LOAI = [
    { id: 'QUESTION', nhan: 'Hỏi kỹ thuật', tt: 'IN_DISCUSSION' },
    { id: 'SUBSTITUTION_REQUEST', nhan: 'Xin chuyển đổi', tt: 'SUBSTITUTION_REQUESTED' },
    { id: 'NOTE', nhan: 'Ghi chú', tt: 'PENDING' },
  ];

  const gui = async () => {
    if (!chon || !noiDung.trim()) return;
    setDangGui(true);
    setLoi(null);
    try {
      await addTechComment(chon.id, {
        content: noiDung.trim(),
        commentType: loai,
        threadStatus: LOAI.find((x) => x.id === loai)?.tt ?? 'PENDING',
      });
      // Dòng vừa nêu chỉ lọt qua bộ lọc ở lần gọi API kế tiếp — bắt buộc tải lại,
      // quên chỗ này thì bấm Gửi xong màn vẫn trống, người dùng tưởng mất dữ liệu.
      await onCreated();
      setChon(null); setNoiDung(''); setTim(''); setMo(false);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không gửi được');
    } finally {
      setDangGui(false);
    }
  };

  if (!mo) {
    return (
      <button
        onClick={() => setMo(true)}
        className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-slate-300 rounded-xl text-body text-slate-500 hover:border-[var(--color-brand,#002046)] hover:text-[var(--color-brand,#002046)] transition-colors"
      >
        <span className="material-symbols-outlined text-[18px]">add_comment</span>
        Nêu một yêu cầu làm rõ
      </button>
    );
  }

  return (
    <div className="border border-slate-200 rounded-xl bg-white p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="text-body font-semibold text-slate-800">Nêu yêu cầu làm rõ</div>
        <button onClick={() => setMo(false)} className="text-slate-400 hover:text-slate-600">
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <div className="mb-4">
        <label className="block text-caption text-slate-500 mb-1.5">Chọn dòng vật tư của phiếu</label>
        {chon ? (
          <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="min-w-0">
              <span className="text-body font-semibold text-slate-800">{chon.itemCode}</span>
              <span className="text-caption text-slate-500 ml-2 truncate">{chon.itemName}</span>
            </div>
            <button onClick={() => setChon(null)} className="text-caption text-slate-400 hover:text-slate-600 shrink-0 ml-3">
              đổi
            </button>
          </div>
        ) : (
          <>
            <input
              type="text"
              value={tim}
              onChange={(e) => setTim(e.target.value)}
              placeholder={`Tìm trong ${conLai.length} dòng chưa có yêu cầu…`}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-caption focus:outline-none focus:ring-1 focus:ring-[var(--color-brand)]/30"
            />
            {tim.trim() !== '' && (
              <div className="mt-1 max-h-52 overflow-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {ketQua.length === 0 && (
                  <div className="px-3 py-2 text-caption text-slate-400">Không có dòng nào khớp</div>
                )}
                {ketQua.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => { setChon(l); setTim(''); }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50"
                  >
                    <span className="text-caption font-semibold text-slate-700">{l.itemCode}</span>
                    <span className="text-caption text-slate-500 ml-2">{l.itemName}</span>
                    {l.grade && <span className="text-caption text-slate-400 ml-2">{l.grade}</span>}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="mb-4">
        <label className="block text-caption text-slate-500 mb-1.5">Loại</label>
        <div className="flex gap-1.5">
          {LOAI.map((x) => (
            <button
              key={x.id}
              onClick={() => setLoai(x.id)}
              className={`px-3 py-1.5 rounded-lg text-caption font-medium transition-colors ${
                loai === x.id
                  ? 'bg-[var(--color-brand,#002046)] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {x.nhan}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4">
        <label className="block text-caption text-slate-500 mb-1.5">Nội dung</label>
        <textarea
          value={noiDung}
          onChange={(e) => setNoiDung(e.target.value)}
          rows={3}
          placeholder="Ví dụ: bản vẽ cho phép hai tiêu chuẩn, xin xác nhận mua theo tiêu chuẩn nào."
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-caption focus:outline-none focus:ring-1 focus:ring-[var(--color-brand)]/30"
        />
      </div>

      {loi && (
        <div className="mb-3 px-3 py-2 bg-red-50 rounded-lg text-caption text-red-600">{loi}</div>
      )}

      <button
        onClick={gui}
        disabled={!chon || !noiDung.trim() || dangGui}
        className="px-4 py-2 bg-[var(--color-brand,#002046)] text-white rounded-lg text-body font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
      >
        {dangGui ? 'Đang gửi…' : 'Gửi yêu cầu'}
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

function LamRoKyThuatNoiDung() {
  const searchParams = useSearchParams();
  const prId = searchParams.get('prId') || '';
  const { project: duAnThanhBen } = useWorkspace();

  const [data, setData] = useState<TechThreadsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPanel, setSelectedPanel] = useState<TechThreadRow | null>(null);
  const [historyPanel, setHistoryPanel] = useState<{ itemCode: string; itemName: string } | null>(null);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterSearch, setFilterSearch] = useState('');

  const load = useCallback(async () => {
    if (!prId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTechThreadsByPR(prId);
      setData(res);
    } catch (e) {
      setError(
        `Không tải được nội dung làm rõ kỹ thuật — /api/v1/tech-comments. ${
          e instanceof Error ? e.message : 'Máy chủ không phản hồi'
        }`
      );
    } finally {
      setLoading(false);
    }
  }, [prId]);

  useEffect(() => { load(); }, [load]);

  const handleQuickStatus = async (prDetailId: string, status: string, note: string) => {
    try {
      await updateTechThreadStatus(prDetailId, { threadStatus: status, note });
      await load();
    } catch (e) {
      // 26/08/2026 — trước đây catch rỗng: bấm Duyệt / Từ chối trên thẻ mà máy chủ
      // từ chối thì huy hiệu giữ nguyên và không một chữ báo, người duyệt tưởng xong.
      toast.error(
        `Không đổi được trạng thái luồng — ${e instanceof Error ? e.message : 'máy chủ không phản hồi'}`,
      );
    }
  };

  const filteredRows = data?.rows.filter((r) => {
    if (filterStatus !== 'ALL' && r.threadStatus !== filterStatus) return false;
    if (filterSearch) {
      const s = filterSearch.toLowerCase();
      return r.itemCode.toLowerCase().includes(s) || r.itemName.toLowerCase().includes(s);
    }
    return true;
  }) ?? [];

  const summary = data?.summary;

  return (
    // 15/08/2026 — khung chuẩn giống /mua-hang và /duyet:
    //   · có thanh menu (M-01). Trước đây trang này không dựng Sidebar nên bấm vào là mất
    //     sạch điều hướng.
    //   · cột dọc h-screen overflow-hidden; tiêu đề, thẻ đếm và thanh lọc nằm ngoài vùng cuộn
    //     nên luôn thấy (M-04). Trước đây cả trang cao 51.949px — 58 màn hình — cuộn xuống
    //     12% là thanh lọc và nút Tạo RFQ đã ra khỏi màn, muốn lọc lại phải cuộn ngược lên đầu.
    // 26/08/2026 — error chỉ chuyển lên khung khi CHƯA có gì để bày (!data). Đang xem
    //   danh sách mà lượt tải lại hỏng thì giữ nguyên bảng; dải đỏ trong thân trang báo là đủ.
    <AppShell
      step="1c"
      eyebrow={
        data?.project
          ? `Yêu cầu mua (PR) · ${data.project.code} · phiếu ${data.pr.prRef}`
          : 'Yêu cầu mua (PR)'
      }
      title="Làm Rõ Kỹ Thuật"
      subtitle="Các dòng vật tư còn vướng về kỹ thuật, và tiến độ gỡ vướng trước khi hỏi giá."
      variant="fill"
      error={!data ? error : null}
      onRetry={load}
      actions={
        summary ? (
          // 26/08/2026 — trước đây là <a href="/bao-gia?prId=…">. Hai chỗ sai:
          //   · /bao-gia chỉ đọc tham số 'tab', KHÔNG đọc 'prId' — tham số rơi vào hư
          //     không, bảng bên kia vẫn liệt kê toàn hệ thống. Giữ một tham số vô tác
          //     dụng chỉ khiến người sau tưởng đã có bộ lọc theo phiếu. Bỏ hẳn, và đổi
          //     nhãn cho đúng việc nút làm thật: đưa sang bảng 'Cần hỏi giá' của bước 2
          //     (tab mặc định của /bao-gia), chứ nó không tự tạo RFQ nào cả.
          //   · <a> nạp lại toàn bộ ứng dụng, mất trạng thái; <Link> điều hướng trong app.
          <Link href="/bao-gia" className="btn btn-primary">
            <span className="material-symbols-outlined text-[16px]">forward_to_inbox</span>
            Sang bước 2 — Hỏi giá ({summary.readyForRFQ}/{summary.total} SKU sẵn sàng)
          </Link>
        ) : undefined
      }
      toolbar={
        <div className="flex flex-col gap-2.5">
          {summary && (
            <div className="flex flex-wrap items-baseline gap-4">
              {[
                // 'Tổng SKU' cũ mơ hồ — tổng của phiếu hay tổng đang hiện? Tách hẳn ra,
                // để không lặp lại chuyện 230 dòng vô can bị đọc thành 230 việc phải làm.
                { label: 'dòng của phiếu', value: summary.total, color: '' },
                { label: 'có yêu cầu làm rõ', value: summary.raised, color: '' },
                {
                  label: 'đang vướng',
                  value: summary.openIssues,
                  color: summary.openIssues
                    ? 'text-[var(--color-warning)]'
                    : 'text-[var(--color-muted)]',
                },
                {
                  label: 'đã làm rõ',
                  value: summary.clarified + summary.approved,
                  color: 'text-[var(--color-success)]',
                },
                { label: 'từ chối', value: summary.rejected, color: 'text-[var(--color-danger)]' },
              ].map((kpi) => (
                <div key={kpi.label} className="flex items-baseline gap-1.5">
                  <span className={`text-h3 font-bold tabular-nums ${kpi.color}`}>{kpi.value}</span>
                  <span className="text-caption text-[var(--color-muted)]">{kpi.label}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative w-full max-w-xs">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[var(--color-muted)] pointer-events-none">
                search
              </span>
              <input
                type="text"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                aria-label="Tìm vật tư"
                placeholder="Tìm mã, tên vật tư…"
                className="input w-full pl-9"
              />
            </div>
            <div className="flex gap-1 flex-wrap">
              {[
                // Nhãn cũ 'Chưa làm rõ' khớp 230/230 dòng vì mọi dòng đều bị gán PENDING.
                // Nay danh sách chỉ còn dòng CÓ yêu cầu, PENDING mang nghĩa thật: đã nêu,
                // chưa ai xử lý.
                { id: 'ALL', label: 'Tất cả' },
                { id: 'PENDING', label: 'Chưa xử lý' },
                { id: 'IN_DISCUSSION', label: 'Đang trao đổi' },
                { id: 'SUBSTITUTION_REQUESTED', label: 'Xin chuyển đổi' },
                { id: 'CLARIFIED', label: 'Đã làm rõ' },
                { id: 'APPROVED', label: 'Đã duyệt' },
                { id: 'REJECTED', label: 'Từ chối' },
              ].map((f) => (
                <button
                  key={f.id}
                  aria-pressed={filterStatus === f.id}
                  onClick={() => setFilterStatus(f.id)}
                  className="chip"
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      }
    >

      {/* ── Vùng cuộn: chỉ danh sách thẻ cuộn ── */}
      <div className="flex-1 overflow-auto min-h-0">
      {/* Content */}
      <div className="px-8 py-6">
        {!prId && (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
            <span className="material-symbols-outlined text-[48px]">link</span>
            <Link href="/mua-hang" className="text-body text-[#1B365D] hover:underline">
              Mở trang này từ màn hình PR
            </Link>
            <div className="text-caption">bấm biểu tượng người thợ (1c) ở dòng PR</div>
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <span className="material-symbols-outlined animate-spin text-[28px] mr-2">progress_activity</span>
            Đang tải...
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-50 rounded-lg text-red-600 text-body flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            {error}
          </div>
        )}

        {/* Băng vàng CHỈ hiện khi phiếu thuộc dự án khác dự án đang chọn ở thanh bên.
            Cố ý chỉ cảnh báo, KHÔNG tự đổi lựa chọn: WorkspaceContext ghi vào
            localStorage nên tự nhảy dự án sẽ kéo theo mọi màn khác. */}
        {data?.project && duAnThanhBen && data.project.code !== duAnThanhBen.code && (
          <div className="mb-4 flex items-start gap-2 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg">
            <span className="material-symbols-outlined text-[18px] text-amber-600">warning</span>
            <div className="text-caption text-amber-800">
              Thanh bên đang chọn <strong>{duAnThanhBen.code}</strong>, nhưng phiếu này thuộc{' '}
              <strong>{data.project.code}</strong> — {data.project.name}.
            </div>
          </div>
        )}

        {/* 26/08/2026 — bỏ `!error` khỏi điều kiện này. Có nó thì đang xem danh sách
            mà lượt tải lại hỏng là bảng, thẻ đếm và biểu mẫu BIẾN MẤT sạch, chỉ còn
            dải đỏ. Lỗi khi đã có dữ liệu thì báo bên cạnh, không được nuốt dữ liệu. */}
        {!loading && prId && data && (
          <>
            {data.rows.length === 0 ? (
              // Chưa ai nêu yêu cầu nào. KHÔNG dùng dấu tích xanh: 'xong rồi' và
              // 'chưa ai bắt đầu' là hai chuyện khác hẳn nhau.
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-2 mb-4">
                <span className="material-symbols-outlined text-[44px]">engineering</span>
                <div className="text-body text-slate-500">Chưa có yêu cầu làm rõ nào cho phiếu này</div>
                <div className="text-caption text-center max-w-md">
                  Danh sách này chỉ hiện những dòng vật tư thật sự cần kỹ thuật làm rõ.
                  Cả {data.summary.total} dòng của phiếu hiện không vướng gì.
                </div>
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-2 mb-4">
                <span className="material-symbols-outlined text-[44px]">filter_alt_off</span>
                <div className="text-body">
                  Bộ lọc đang ẩn hết {data.rows.length} yêu cầu
                </div>
              </div>
            ) : null}

            <div className="mb-5 max-w-3xl">
              <BieuMauNeuYeuCau
                prLines={data.prLines}
                daCoYeuCau={new Set(data.rows.map((r) => r.prDetailId))}
                onCreated={load}
              />
            </div>
          </>
        )}

        {/* M-07 — 15/08/2026: trước đây `grid-cols-1 max-w-3xl` nên 434 thẻ xếp một cột,
                  chỉ dùng ~1.010px trong màn 1.512px và trang cao 51.949px.
                  Xếp nhiều cột theo bề ngang: hẹp thì tự về một cột. */}
              {filteredRows.length > 0 && (
              <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-3">
          {filteredRows.map((row) => (
            <SkuCard
              key={row.prDetailId}
              row={row}
              onOpenPanel={() => setSelectedPanel(row)}
              onOpenHistory={() => setHistoryPanel({ itemCode: row.itemCode, itemName: row.itemName })}
              onQuickStatus={async (status, note) => {
                await handleQuickStatus(row.prDetailId, status, note);
              }}
            />
          ))}
        </div>
              )}
      </div>

      </div>{/* hết vùng cuộn */}

      {/* Panels */}
      {selectedPanel && (
        <TechPanel
          row={selectedPanel}
          onClose={() => setSelectedPanel(null)}
          onUpdated={async () => {
            await load();
            // Re-sync selectedPanel with fresh data
            setData((prev) => {
              if (!prev) return prev;
              const updated = prev.rows.find((r) => r.prDetailId === selectedPanel.prDetailId);
              if (updated) setSelectedPanel(updated);
              return prev;
            });
          }}
        />
      )}

      {historyPanel && (
        <PurchaseHistoryPanel
          itemCode={historyPanel.itemCode}
          itemName={historyPanel.itemName}
          onClose={() => setHistoryPanel(null)}
        />
      )}
      
    </AppShell>
  );
}

// Next 16: useSearchParams() phải nằm trong ranh giới Suspense, nếu không thì
// bước dựng trang tĩnh của `next build` ném lỗi và dừng cả build.
export default function LamRoKyThuatPage() {
  return (
    <Suspense fallback={<AppShell step="1c" eyebrow="Yêu cầu mua (PR)" title="Làm Rõ Kỹ Thuật" variant="fill" loading>{null}</AppShell>}>
      <LamRoKyThuatNoiDung />
    </Suspense>
  );
}
