// ============================================================
// COMPONENT: AppShell.tsx — khung trang dùng chung (24/08/2026)
//
// Vì sao có nó. Trước đây MỖI trang tự dựng khung, và có hai kiểu dựng:
//
//   kiểu A (14 trang, đúng):  <div class="flex min-h-screen bg-[#f4f6fb]">
//                               <Sidebar/><div class="flex-1 ml-64 px-8 …">
//   kiểu B ( 6 trang, hỏng):  <div class="flex h-screen bg-slate-50">
//                               <Sidebar/><main class="flex-1 overflow-auto">
//
// Kiểu B thiếu `ml-64`. Thanh menu là `position: fixed` nên nó KHÔNG chiếm chỗ
// trong dòng chảy; `flex-1` vì thế ăn trọn bề ngang và 256px đầu tiên của nội
// dung nằm lọt dưới thanh menu — đúng cảnh anh Hưng nhìn thấy ở /check-ma và
// /bao-gia-du-an. Lỗi này tái đi tái lại vì mỗi trang mới lại chép tay cái khung.
//
// Khung ở đây đóng luôn khoảng chừa, nền, bề rộng tối đa, đầu trang, và ba
// trạng thái đang tải / lỗi / rỗng. Trang mới chỉ việc bọc — không còn gì để quên.
// ============================================================

'use client';

import type { ReactNode } from 'react';
import { Sidebar } from './Sidebar';

export interface AppShellProps {
  /** Số bước quy trình, ghi đúng như trong thanh menu: '1a', '2b', '3'… */
  step?: string;
  /** Chữ nhỏ phía trên tiêu đề — tên nhóm chức năng. */
  eyebrow?: string;
  title: string;
  /** Một câu giải thích trang này làm gì. Bỏ trống nếu tiêu đề đã đủ rõ. */
  subtitle?: ReactNode;
  /** Nút thao tác nằm bên phải đầu trang. */
  actions?: ReactNode;
  /**
   * 'scroll' — cả trang cuộn (mặc định, hợp với trang thẻ/biểu mẫu).
   * 'fill'   — trang cao đúng màn hình, phần bên trong tự cuộn (bảng lớn,
   *            khung chia đôi). children nhận nguyên chiều cao còn lại.
   */
  variant?: 'scroll' | 'fill';
  /** 'narrow' giới hạn 896px — dùng cho trang cài đặt, biểu mẫu. */
  width?: 'wide' | 'narrow';
  /** Dải mảnh dưới đầu trang: thanh lọc, thanh tab… dính theo khi cuộn. */
  toolbar?: ReactNode;
  loading?: boolean;
  loadingText?: string;
  error?: string | null;
  onRetry?: () => void;
  children: ReactNode;
}

/**
 * Khung trần: chỉ nền + thanh menu + khoảng chừa. Dùng cho màn hình chia đôi
 * kiểu chủ–chi tiết (/duyet), nơi tiêu đề thuộc về bản ghi đang mở chứ không
 * thuộc về trang, nên một dải đầu trang nữa chỉ ăn mất chiều cao.
 */
export function AppFrame({
  children,
  variant = 'fill',
}: {
  children: ReactNode;
  variant?: 'scroll' | 'fill';
}) {
  return (
    <div className={`app-canvas${variant === 'fill' ? ' app-canvas--fill' : ''}`}>
      <Sidebar />
      <div className="app-main">{children}</div>
    </div>
  );
}

export function AppShell({
  step,
  eyebrow,
  title,
  subtitle,
  actions,
  variant = 'scroll',
  width = 'wide',
  toolbar,
  loading = false,
  loadingText = 'Đang tải dữ liệu…',
  error = null,
  onRetry,
  children,
}: AppShellProps) {
  const bodyClass = [
    'page-body',
    variant === 'fill' ? 'page-body--fill' : '',
    width === 'narrow' ? 'page-body--narrow' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`app-canvas${variant === 'fill' ? ' app-canvas--fill' : ''}`}>
      <Sidebar />

      <div className="app-main">
        <header className="page-head">
          <div className="page-head__inner">
            <div className="min-w-0">
              {(step || eyebrow) && (
                <div className="page-head__eyebrow">
                  {step && <span className="page-head__step">{step}</span>}
                  {eyebrow && <span className="label">{eyebrow}</span>}
                </div>
              )}
              <h1 className="page-head__title">{title}</h1>
              {subtitle && <p className="page-head__sub">{subtitle}</p>}
            </div>
            {actions && <div className="page-head__actions">{actions}</div>}
          </div>
          {toolbar && (
            <div className="border-t border-[var(--color-border)]">
              <div className="mx-auto w-full max-w-[var(--content-max)] px-8 py-2.5">
                {toolbar}
              </div>
            </div>
          )}
        </header>

        <div className={bodyClass}>
          {loading ? (
            <ShellLoading text={loadingText} />
          ) : error ? (
            <ShellError message={error} onRetry={onRetry} />
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}

function ShellLoading({ text }: { text: string }) {
  return (
    <div className="empty" role="status" aria-live="polite">
      <span className="material-symbols-outlined empty__icon animate-spin">progress_activity</span>
      <span className="empty__title">{text}</span>
    </div>
  );
}

function ShellError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <span className="material-symbols-outlined empty__icon text-[var(--color-danger)]">
        error
      </span>
      <span className="empty__title">Không tải được dữ liệu</span>
      <span className="empty__hint">{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-secondary mt-2" onClick={onRetry}>
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Thử lại
        </button>
      )}
    </div>
  );
}

/** Trạng thái rỗng dùng chung — trước đây mỗi trang tự viết một kiểu. */
export function EmptyState({
  icon = 'inbox',
  title,
  hint,
  action,
}: {
  icon?: string;
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="material-symbols-outlined empty__icon">{icon}</span>
      <span className="empty__title">{title}</span>
      {hint && <span className="empty__hint">{hint}</span>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Thẻ số liệu. `tone` chỉ dùng khi con số mang nghĩa cảnh báo, không để trang trí. */
export function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'brand' | 'success' | 'warning' | 'danger';
}) {
  const mau =
    tone === 'success'
      ? 'var(--color-success)'
      : tone === 'warning'
        ? 'var(--color-warning)'
        : tone === 'danger'
          ? 'var(--color-danger)'
          : tone === 'brand'
            ? 'var(--color-brand)'
            : undefined;

  return (
    <div
      className={`kpi${tone ? ' kpi--accent' : ''}`}
      style={mau ? ({ '--kpi-accent': mau } as React.CSSProperties) : undefined}
    >
      <span className="kpi__label">{label}</span>
      <span className="kpi__value" style={mau ? { color: mau } : undefined}>
        {value}
      </span>
      {hint && <span className="kpi__hint">{hint}</span>}
    </div>
  );
}
