"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import { useApp } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Alerta, Campo, Carregando } from "@/components/ui";

function Onboarding() {
  const { recarregarPerfil, sair } = useApp();
  const [nome, setNome] = useState(""); const [erro, setErro] = useState(""); const [busy, setBusy] = useState(false);
  async function criar(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErro("");
    try { await api("/api/escritorios", { corpo: { nome } }); recarregarPerfil(); } catch (err: any) { setErro(err.message); } finally { setBusy(false); }
  }
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <form onSubmit={criar} className="card p-6 w-full max-w-md space-y-4">
        <h1 className="text-xl font-bold text-brand-900">Bem-vindo ao Núcleo NFS-e</h1>
        <p className="text-sm text-ink-500">Cadastre o seu escritório (ou a sua empresa). Depois você adiciona as empresas que emitem notas.</p>
        <Campo rotulo="Nome do escritório"><input className="input" required minLength={2} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Núcleo Organização Contábil" /></Campo>
        {erro && <Alerta tom="erro">{erro}</Alerta>}
        <div className="flex justify-between"><button type="button" className="btn-ghost" onClick={sair}>Sair</button><button className="btn-primary" disabled={busy}>{busy ? "Criando…" : "Continuar"}</button></div>
      </form>
    </main>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { carregando, user, semEscritorio } = useApp();
  const router = useRouter();
  useEffect(() => { if (!carregando && !user) router.replace("/login"); }, [carregando, user, router]);
  if (carregando || !user) return <Carregando />;
  if (semEscritorio) return <Onboarding />;
  return <AppShell>{children}</AppShell>;
}
