import { Children } from "react";
import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from "react";

export function PageHeading({
  eyebrow,
  title,
  description,
  actions
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return <div className="page-heading">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="page-description">{description}</p>
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>;
}

export function Panel({
  title,
  description,
  actions,
  children,
  className = ""
}: PropsWithChildren<{
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}>) {
  return <section className={`panel ${className}`}>
    {(title || description || actions) && <div className="panel-heading">
      <div>
        {title && <h2>{title}</h2>}
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="panel-actions">{actions}</div>}
    </div>}
    {children}
  </section>;
}

export function Notice({
  tone = "info",
  children
}: PropsWithChildren<{ tone?: "info" | "success" | "warning" | "error" }>) {
  return <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
    <span className="notice-mark" aria-hidden="true">{tone === "success" ? "✓" : tone === "error" ? "!" : "i"}</span>
    <div>{children}</div>
  </div>;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "quiet" | "danger" }) {
  return <button className={`button button-${variant} ${className}`} {...props} />;
}

export function StatusBadge({ value }: { value: string }) {
  const normalized = value.toUpperCase();
  const state = /COMPLETED|READY|DELIVERED|APPROVED|PUBLISHED|CONNECTED|HEALTHY/.test(normalized)
    ? "success"
    : /FAILED|INVALID|UNAVAILABLE|REJECTED|NOT_READY/.test(normalized)
      ? "danger"
      : /PENDING|INITIATED|GENERATING|SUBMITTED|QUEUED/.test(normalized)
        ? "pending"
        : "neutral";
  const label = value.toLowerCase().split(/[_\s]+/).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  return <span className={`status-badge status-${state}`}><span className="status-dot" />{label}</span>;
}

export function Field({
  label,
  hint,
  children
}: PropsWithChildren<{ label: string; hint?: string }>) {
  return <label className="field">
    <span className="field-label">{label}</span>
    {children}
    {hint && <span className="field-hint">{hint}</span>}
  </label>;
}

export function EmptyState({
  title,
  children,
  action
}: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  return <div className="empty-state">
    <div className="empty-icon" aria-hidden="true">—</div>
    <h3>{title}</h3>
    <div className="empty-copy">{children}</div>
    {action && <div className="empty-action">{action}</div>}
  </div>;
}

export function LoadingState({ label = "Loading information…" }: { label?: string }) {
  return <div className="loading-state" role="status"><span className="loading-dot" />{label}</div>;
}

export function MetricCard({
  label,
  value,
  detail,
  tone = "navy"
}: {
  label: string;
  value: string;
  detail: string;
  tone?: "navy" | "teal" | "gold" | "slate";
}) {
  return <div className={`metric-card metric-${tone}`}>
    <span className="metric-label">{label}</span>
    <strong>{value}</strong>
    <span className="metric-detail">{detail}</span>
  </div>;
}

export function DataTable({
  headings,
  children,
  emptyMessage = "No records to display."
}: PropsWithChildren<{ headings: string[]; emptyMessage?: string }>) {
  const hasRows = Children.count(children) > 0;
  return <div className="table-scroll">
    <table className="data-table">
      <thead><tr>{headings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
      <tbody>{hasRows ? children : <tr><td className="table-empty" colSpan={headings.length}>{emptyMessage}</td></tr>}</tbody>
    </table>
  </div>;
}
