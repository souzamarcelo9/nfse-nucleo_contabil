"use client";
import { useEffect, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import type { StatusNota } from "@/lib/nfse/types";

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-500"><Loader2 size={16} className="animate-spin" /> {texto}</div>;
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="text-center py-14 px-6">
      <p className="font-semibold text-ink-700">{titulo}</p>
      {texto && <p className="text-sm text-ink-500 mt-1 max-w-md mx-auto">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

const TONS = {
  erro: { cls: "bg-rose-50 text-rose-800 border-rose-100", Icone: AlertTriangle },
  ok: { cls: "bg-emerald-50 text-emerald-800 border-emerald-100", Icone: CheckCircle2 },
  info: { cls: "bg-brand-50 text-brand-900 border-brand-100", Icone: Info },
  aviso: { cls: "bg-amber-50 text-amber-900 border-amber-200", Icone: AlertTriangle },
} as const;

export function Alerta({ tom = "info", children }: { tom?: keyof typeof TONS; children: ReactNode }) {
  const { cls, Icone } = TONS[tom];
  return <div role={tom === "erro" ? "alert" : undefined} className={`flex items-start gap-2 text-sm border rounded-lg p-3 ${cls}`}><Icone size={16} className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1">{children}</div></div>;
}

const STATUS: Record<StatusNota, { rotulo: string; cls: string }> = {
  autorizada: { rotulo: "Autorizada", cls: "bg-emerald-50 text-emerald-700" },
  cancelada: { rotulo: "Cancelada", cls: "bg-ink-100 text-ink-500" },
  rejeitada: { rotulo: "Rejeitada", cls: "bg-rose-50 text-rose-700" },
  erro: { rotulo: "Falha de envio", cls: "bg-amber-50 text-amber-800" },
  processando: { rotulo: "Processando", cls: "bg-brand-50 text-brand-700" },
  validada: { rotulo: "Teste validado", cls: "bg-sky-50 text-sky-700" },
};
export function SeloStatus({ status }: { status: StatusNota }) {
  const s = STATUS[status] || { rotulo: status, cls: "bg-ink-100 text-ink-500" };
  return <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full ${s.cls}`}>{s.rotulo}</span>;
}

export function Modal({ aberto, onFechar, titulo, children, largura = "max-w-lg" }: { aberto: boolean; onFechar: () => void; titulo: string; children: ReactNode; largura?: string }) {
  useEffect(() => {
    if (!aberto) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-ink-900/50" onClick={onFechar} />
      <div className={`relative bg-white w-full ${largura} max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-xl`}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/5 sticky top-0 bg-white z-10">
          <h2 className="font-semibold text-brand-900">{titulo}</h2>
          <button onClick={onFechar} aria-label="Fechar" className="p-1 rounded-md text-ink-500 hover:bg-ink-100"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Campo({ rotulo, dica, children, className = "" }: { rotulo: string; dica?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{rotulo}</span>
      {children}
      {dica && <span className="block text-[11px] text-ink-500 mt-1">{dica}</span>}
    </label>
  );
}

export function Titulo({ titulo, sub, acao }: { titulo: string; sub?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div><h1 className="text-xl font-bold text-brand-900">{titulo}</h1>{sub && <p className="text-sm text-ink-500 mt-0.5">{sub}</p>}</div>
      {acao}
    </div>
  );
}
