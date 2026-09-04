// ============================================================
// F-BID-A: SelectionModeChooser — chọn 1 trong 5 mode duyệt NCC.
// Khi user switch mode → confirm dialog warn về reset selection.
// Save → PATCH /api/v1/bid-analyses/:id/selection-mode
// ============================================================
'use client';

import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  SELECTION_MODES,
  suggestSelectionMode,
  type SelectionMode,
} from '@/lib/bid-status';
import { setBidSelectionMode } from '@/lib/api';

export interface SelectionModeChooserProps {
  bidAnalysisId: string;
  currentMode: SelectionMode;
  itemsCount: number;
  uniqueGroups: number;
  onModeChange?: (newMode: SelectionMode, resetCount: number) => void;
  disabled?: boolean;
  className?: string;
}

export function SelectionModeChooser({
  bidAnalysisId,
  currentMode,
  itemsCount,
  uniqueGroups,
  onModeChange,
  disabled = false,
  className = '',
}: SelectionModeChooserProps) {
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<SelectionMode | null>(null);

  const suggested = useMemo(
    () => suggestSelectionMode(itemsCount, uniqueGroups),
    [itemsCount, uniqueGroups]
  );

  // 26/08/2026 — đổi mã máy (PER_GROUP, AUTO_MIN_PRICE…) thành nhãn tiếng Việt.
  // Vì sao: đây là hộp hỏi trước một thao tác xoá lựa chọn NCC đã duyệt — chỗ cần
  // nói rõ nhất. Nhãn tử tế đã có sẵn trong SELECTION_MODES, các thẻ chế độ ngay
  // phía trên đang dùng nó rồi, không lý gì hộp xác nhận lại nói bằng tiếng máy.
  function nhanCheDo(mode: SelectionMode) {
    return SELECTION_MODES.find((m) => m.key === mode)?.label ?? mode;
  }

  async function commit(mode: SelectionMode) {
    if (mode === currentMode) {
      setPending(null);
      return;
    }
    setSaving(true);
    try {
      // Đi qua apiRequest: tự gắn Authorization + X-CSRF-Token, tự lấy lại thẻ khi 403.
      const data = await setBidSelectionMode(bidAnalysisId, mode);
      if (!data.success) {
        throw new Error(data.error || 'Đổi chế độ thất bại');
      }
      const resetCount = data.resetCount ?? 0;
      toast.success(
        resetCount > 0
          ? `Đã chuyển sang "${nhanCheDo(mode)}", bỏ ${resetCount} lựa chọn NCC cũ`
          : `Đã chuyển sang "${nhanCheDo(mode)}"`
      );
      onModeChange?.(mode, resetCount);
    } catch (e) {
      toast.error(`Lỗi đổi mode: ${(e as Error).message}`);
    } finally {
      setSaving(false);
      setPending(null);
    }
  }

  function handleSelect(mode: SelectionMode) {
    if (disabled || saving) return;
    if (mode === currentMode) return;
    setPending(mode);
  }

  return (
    <div className={`bg-white rounded-lg border border-slate-200 p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Chế độ chọn nhà cung cấp</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {itemsCount} items · {uniqueGroups} nhóm vật tư · gợi ý:{' '}
            {/* 26/08/2026 — in NHÃN TIẾNG VIỆT, không in mã máy. Hộp xác nhận đã dẹp mã
                máy rồi mà chỗ này vẫn để lộ AUTO_MIN_PRICE cho người dùng đọc. */}
            <span className="font-bold text-blue-600">{nhanCheDo(suggested)}</span>
          </p>
        </div>
        {currentMode !== suggested && (
          <button
            type="button"
            onClick={() => handleSelect(suggested)}
            className="text-xs px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold"
            disabled={disabled || saving}
          >
            Dùng gợi ý
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {SELECTION_MODES.map((m) => {
          const active = m.key === currentMode;
          const isSuggested = m.key === suggested;
          // 22/08 — chế độ PER_GROUP đang được mời chào cả khi đợt chỉ có ĐÚNG 1 nhóm
          // vật tư, lúc đó nó giống hệt PER_BID. Đo được 201/251 đợt chỉ có 1 nhóm, và
          // trên thực tế 0/251 đợt từng dùng chế độ này. Nay chặn và nói rõ lý do.
          const vuotNhom = m.key === 'PER_GROUP' && uniqueGroups < 2;
          const khoa = disabled || saving || (vuotNhom && !active);
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => { if (!vuotNhom || active) handleSelect(m.key); }}
              disabled={khoa}
              title={vuotNhom ? 'Đợt này chỉ có 1 nhóm vật tư — chia theo nhóm sẽ ra đúng 1 lô, không khác gì chọn 1 NCC cho cả đợt' : m.bestFor}
              className={`text-left p-3 rounded-lg border-2 transition-all ${
                active
                  ? 'border-blue-600 bg-blue-50 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              } ${khoa ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <div className="flex items-start gap-2">
                <span
                  className={`material-symbols-outlined text-[20px] ${
                    active ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  {m.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-xs font-bold ${
                        active ? 'text-blue-900' : 'text-slate-700'
                      }`}
                    >
                      {m.label}
                    </span>
                    {vuotNhom && !active && (
                      <span className="text-[11px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold">
                        chỉ 1 nhóm
                      </span>
                    )}
                    {isSuggested && !active && !vuotNhom && (
                      <span className="text-[11px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">
                        Gợi ý
                      </span>
                    )}
                    {active && (
                      <span className="text-[11px] bg-blue-600 text-white px-1.5 py-0.5 rounded font-bold">
                        Đang dùng
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-tight">{m.description}</p>
                  <p className="text-[11px] text-slate-400 mt-1 italic">Phù hợp: {m.bestFor}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {pending && pending !== currentMode && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => !saving && setPending(null)}
          role="dialog"
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-lg font-black text-slate-900 mb-2">
              Xác nhận chuyển sang &ldquo;{nhanCheDo(pending)}&rdquo;?
            </h4>
            <p className="text-sm text-slate-600 mb-4">
              Khi chuyển từ <strong>{nhanCheDo(currentMode)}</strong> sang{' '}
              <strong>{nhanCheDo(pending)}</strong>, các lựa chọn NCC hiện tại có thể bị bỏ
              (chọn theo từng dòng, NCC thắng cả đợt, chọn theo nhóm, điểm chấm NCC). Tiếp tục?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={saving}
                className="px-3 py-1.5 rounded text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => commit(pending)}
                disabled={saving}
                className="px-3 py-1.5 rounded text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Đang lưu...' : `Xác nhận → ${nhanCheDo(pending)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
