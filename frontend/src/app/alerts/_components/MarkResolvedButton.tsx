'use client';

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { ensureCsrfToken } from '@/lib/api';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5005';

interface Props {
  canonicalKey: string;
  resolved: boolean;
  onChanged: () => void;
}

export function MarkResolvedButton({ canonicalKey, resolved, onChanged }: Props) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    const verb = resolved ? 'unresolve' : 'resolve';
    const toastId = toast.loading(resolved ? 'Đang mở lại alert…' : 'Đang đánh dấu resolved…');
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('ibshi_token') : null;
      const url = `${API_URL}/api/v1/alerts/${encodeURIComponent(canonicalKey)}/${verb}`;
      const goi = (csrf: string | null) =>
        fetch(url, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
          body: verb === 'resolve' ? JSON.stringify({}) : undefined,
        });

      /* 26/08/2026 — GẮN X-CSRF-Token. Tệp này vẫn `import { ensureCsrfToken }` nhưng
         chưa hề gọi, nên mọi lượt POST đều thiếu header. backend/src/app.js bắt CSRF cho
         toàn bộ /api/v1 trừ ba đường (/auth/login, /auth/csrf-token, /client-errors) —
         /alerts/…/resolve không nằm trong đó, nên mỗi lần bấm đều rơi vào 403 rồi hiện
         toast lỗi. Đây là nút thao tác duy nhất của trang /alerts: thiếu header nghĩa là
         không đánh dấu xử lý được cảnh báo nào. Thử lại một lần với token mới khi 403 vì
         token cũ có thể đã hết hạn sau khi máy chủ khởi động lại — đúng cách apiRequest
         trong lib/api.ts vẫn làm (apiRequest không export nên không dùng lại trực tiếp). */
      let res = await goi(await ensureCsrfToken());
      if (res.status === 403) {
        const loiCu = await res.clone().json().catch(() => ({}) as { error?: string });
        if (String((loiCu as { error?: string }).error || '').includes('CSRF')) {
          const moi = await ensureCsrfToken(true);
          if (moi) res = await goi(moi);
        }
      }
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);
      toast.success(resolved ? 'Đã mở lại alert' : 'Đã đánh dấu resolved', { id: toastId });
      onChanged();
    } catch (e) {
      toast.error(`Lỗi: ${(e as Error).message}`, { id: toastId });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={`text-caption inline-flex items-center gap-1 px-2 py-1 rounded ${
        resolved
          ? 'badge-success hover:opacity-80'
          : 'bg-[var(--color-brand)] text-white hover:opacity-90'
      } disabled:opacity-50`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {resolved ? 'undo' : 'task_alt'}
      </span>
      {busy ? '...' : resolved ? 'Mở lại' : 'Đã xử lý'}
    </button>
  );
}
