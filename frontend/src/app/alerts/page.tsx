'use client';

/**
 * /alerts — F04 Alert Center (Reconciliation gaps dashboard)
 *
 * Đọc snapshot `project_reconciliation.json` qua backend, hiển thị 79 alerts
 * với 3 mức (HIGH/MEDIUM/LOW), filter + search + mark resolved.
 *
 * Spec: specs/F04-alert-center.md (ISS-0007 pilot spec-driven workflow).
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Toaster, toast } from 'react-hot-toast';
import { AppShell } from '@/components/layout/AppShell';
import { AlertKpiCards } from './_components/AlertKpiCards';
import { AlertFilterBar } from './_components/AlertFilterBar';
import { AlertTable } from './_components/AlertTable';
import type { AlertRecord, AlertSummary, Severity } from './_components/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5005';

export default function AlertsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AlertRecord[]>([]);
  const [summary, setSummary] = useState<AlertSummary | null>(null);
  // Lỗi của lượt NẠP. Toast báo ngay rồi tắt; biến này để khung chung báo dai,
  // nếu không người dùng nhìn bảng rỗng lại tưởng đã hết cảnh báo.
  const [loi, setLoi] = useState<string | null>(null);

  // Filter state
  const [severity, setSeverity] = useState<Severity | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [showResolved, setShowResolved] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  async function load() {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setLoi(null);
    const params = new URLSearchParams();
    if (severity !== 'ALL') params.set('severity', severity);
    if (search.trim()) params.set('search', search.trim());
    // Default to open-only; toggle to fetch all (open + resolved)
    if (!showResolved) params.set('resolved', 'false');
    const url = `${API_URL}/api/v1/alerts${params.toString() ? `?${params}` : ''}`;
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('ibshi_token') : null;
      const res = await fetch(url, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: ctrl.signal,
      });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) {
        toast.error(`Tải alerts thất bại: HTTP ${res.status}`);
        setLoi(`Máy chủ trả lỗi HTTP ${res.status} — /api/v1/alerts`);
        return;
      }
      const json = await res.json();
      if (json.success) {
        setData(json.data || []);
        setSummary(json.summary || null);
      } else {
        toast.error(`Tải alerts thất bại: ${json.error || 'không rõ'}`);
        setLoi(`Máy chủ báo lỗi: ${json.error || 'không rõ'} — /api/v1/alerts`);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        console.error('alerts load failed', e);
        toast.error(
          `Không kết nối được API. Kiểm tra NEXT_PUBLIC_API_URL (current: ${API_URL}).`
        );
        setLoi(`Máy chủ không phản hồi — ${API_URL}/api/v1/alerts`);
      }
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }

  // Initial + filter changes (debounce search 250ms)
  useEffect(() => {
    if (!localStorage.getItem('ibshi_authed')) {
      router.push('/login');
      return;
    }
    const t = setTimeout(() => {
      load();
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [severity, search, showResolved]);

  return (
    <>
      {/* Toaster nằm NGOÀI AppShell: khi khung chung dựng trạng thái lỗi thì
          children bị thay, Toaster ở trong sẽ tháo mất và toast không hiện.
          Nó là phần tử position:fixed nên chỗ hiện trên màn hình không đổi. */}
      <Toaster position="top-right" />
    <AppShell
      eyebrow="Đối soát"
      title="Trung tâm cảnh báo"
      subtitle={
        <>
          Các chỗ lệch giữa sổ mua hàng và dữ liệu đã nạp. Ảnh chụp đối soát:{' '}
          <span className="mono">
            {summary?.lastAuditDate
              ? new Date(summary.lastAuditDate).toLocaleDateString('vi-VN')
              : '—'}
          </span>{' '}
          · Tổng cờ: {summary?.totalFlagged ?? 0} · Spec F04 (ISS-0007 pilot)
        </>
      }
      actions={
        <button type="button" onClick={load} className="btn btn-secondary">
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Tải lại
        </button>
      }
      error={data.length === 0 ? loi : null}
      onRetry={load}
    >
      <AlertKpiCards summary={summary} loading={loading} />

      <AlertFilterBar
        severity={severity}
        setSeverity={setSeverity}
        search={search}
        setSearch={setSearch}
        showResolved={showResolved}
        setShowResolved={setShowResolved}
      />

      <AlertTable data={data} loading={loading} onChanged={load} />
    </AppShell>
    </>
  );
}
