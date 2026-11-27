"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BarChart3, Building2, FileInput, FilePlus2, FileText, Home, LogOut, Menu, Users, X } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import { AMBIENTES } from "@/lib/nfse/types";

const NAV = [
  { href: "/inicio", rotulo: "Início", Icone: Home },
  { href: "/emitir", rotulo: "Emitir NFS-e", Icone: FilePlus2 },
  { href: "/notas", rotulo: "Notas emitidas", Icone: FileText },
  { href: "/clientes", rotulo: "Clientes", Icone: Users },
  { href: "/empresas", rotulo: "Empresas", Icone: Building2 },
  { href: "/importar", rotulo: "Importar XML", Icone: FileInput, breve: true },
  { href: "/relatorios", rotulo: "Relatórios", Icone: BarChart3, breve: true },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const p = usePathname();
  const { user, escritorioNome, papel, empresas, empresa, trocarEmpresa, sair } = useApp();
  const [aberto, setAberto] = useState(false);
  const fiscal = empresa ? AMBIENTES[empresa.ambiente]?.fiscal : false;

  const menu = (
    <nav className="flex-1 px-3 space-y-0.5">
      {NAV.map(({ href, rotulo, Icone, breve }) => {
        const ativo = p === href || p.startsWith(href + "/");
        return (
          <Link key={href} href={href} onClick={() => setAberto(false)} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${ativo ? "bg-white/15 text-white" : "text-brand-100 hover:bg-white/10"}`}>
            <Icone size={17} /> <span className="flex-1">{rotulo}</span>
            {breve && <span className="text-[10px] uppercase tracking-wide bg-white/15 rounded px-1.5 py-0.5">em breve</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-brand-900 text-white py-5 sticky top-0 h-screen">
        <div className="px-5 pb-5 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/emblema-nucleo.png" alt="" className="h-9 w-9" />
          <div className="leading-tight"><p className="font-bold text-sm">Núcleo NFS-e</p><p className="text-[11px] text-brand-200">Portal do Contribuinte</p></div>
        </div>
        {menu}
        <div className="px-4 pt-4 border-t border-white/10 text-xs text-brand-100">
          <p className="truncate font-semibold text-white">{escritorioNome}</p>
          <p className="truncate">{user?.email} · {papel}</p>
          <button onClick={sair} className="mt-2 inline-flex items-center gap-1.5 hover:text-white"><LogOut size={13} /> Sair</button>
        </div>
      </aside>

      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-ink-900/50" onClick={() => setAberto(false)} />
          <aside className="relative w-64 h-full flex flex-col bg-brand-900 text-white py-5">
            <button className="absolute right-3 top-3 p-1" aria-label="Fechar menu" onClick={() => setAberto(false)}><X size={18} /></button>
            <p className="px-5 pb-5 font-bold">Núcleo NFS-e</p>{menu}
            <button onClick={sair} className="mx-4 mt-4 text-left text-xs text-brand-100 inline-flex items-center gap-1.5"><LogOut size={13} /> Sair</button>
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {empresa && !fiscal && (
          <div className="bg-amber-100 text-amber-900 text-xs font-semibold text-center py-1.5 px-3">PRODUÇÃO RESTRITA — notas de teste, sem validade fiscal ({empresa.razaoSocial})</div>
        )}
        {empresa && fiscal && (
          <div className="bg-emerald-700 text-white text-xs font-semibold text-center py-1.5 px-3">PRODUÇÃO — as notas emitidas têm validade fiscal ({empresa.razaoSocial})</div>
        )}
        <header className="bg-white border-b border-black/5 px-4 py-2.5 flex items-center gap-3 sticky top-0 z-30">
          <button className="lg:hidden p-1.5 -ml-1 rounded-md hover:bg-ink-100" aria-label="Abrir menu" onClick={() => setAberto(true)}><Menu size={20} /></button>
          <div className="flex-1" />
          {empresas.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-ink-500">
              <span className="hidden sm:inline">Empresa emissora</span>
              <select className="input !w-auto max-w-[260px] !py-1.5" value={empresa?.id || ""} onChange={(e) => trocarEmpresa(e.target.value)}>
                {empresas.filter((e) => e.ativo !== false).map((e) => <option key={e.id} value={e.id}>{e.razaoSocial}</option>)}
              </select>
            </label>
          )}
        </header>
        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
