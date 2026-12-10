import { Link } from "@remix-run/react";
import type { ReactNode } from "react";

import type { Program, ProjectStatus } from "../types";
import { PROGRAM_LABEL, STATUS_LABEL } from "../types";

export const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100";

export const labelClass = "mb-1 block text-sm font-medium text-slate-700";

const buttonBase =
  "inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

const buttonVariants = {
  primary: "bg-emerald-600 text-white hover:bg-emerald-700",
  secondary: "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50",
  danger: "bg-white text-rose-700 ring-1 ring-rose-300 hover:bg-rose-50",
  ghost: "text-slate-600 hover:bg-slate-100",
};

type Variant = keyof typeof buttonVariants;

export function btn(variant: Variant = "primary", extra = "") {
  return `${buttonBase} ${buttonVariants[variant]} ${extra}`;
}

export function LinkButton({
  to,
  variant = "primary",
  children,
  reloadDocument,
}: {
  to: string;
  variant?: Variant;
  children: ReactNode;
  reloadDocument?: boolean;
}) {
  return (
    <Link to={to} className={btn(variant)} reloadDocument={reloadDocument}>
      {children}
    </Link>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-wider text-slate-500">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-slate-600">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  title,
  actions,
  children,
  className = "",
  bodyClass = "p-5",
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

const statusStyles: Record<ProjectStatus, string> = {
  submitted: "bg-amber-50 text-amber-800 ring-amber-200",
  bidding: "bg-sky-50 text-sky-800 ring-sky-200",
  leveling: "bg-violet-50 text-violet-800 ring-violet-200",
  awarded: "bg-emerald-50 text-emerald-800 ring-emerald-200",
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge className={statusStyles[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function ProgramBadge({ program }: { program: Program }) {
  return (
    <Badge className={program === "bloom_led" ? "bg-slate-100 text-slate-700 ring-slate-200" : "bg-teal-50 text-teal-800 ring-teal-200"}>
      {PROGRAM_LABEL[program]}
    </Badge>
  );
}

export function Badge({ children, className = "bg-slate-100 text-slate-700 ring-slate-200" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}>
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</div>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "success"; children: ReactNode }) {
  const tones = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };
  return <div className={`rounded-md border px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>;
}

export function DefinitionList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-slate-500">{k}</dt>
          <dd className="font-medium text-slate-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PowerBidMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#047857" />
      <path d="M16 6c-4 4-6 7.5-6 10.5a6 6 0 0 0 12 0C22 13.5 20 10 16 6Z" fill="#a7f3d0" />
      <path d="M17.5 12 13 18.5h3l-1.5 5 4.5-6.5h-3l1.5-5Z" fill="#065f46" />
    </svg>
  );
}
