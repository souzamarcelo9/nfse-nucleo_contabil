"use client";
import Link from "next/link";
import { where } from "firebase/firestore";
import { useApp } from "@/context/AuthContext";
import { useColecaoQ, orderBy, limit } from "@/lib/useColecao";
import { Alerta, Carregando, SeloStatus, Titulo } from "@/components/ui";
import { formatarData } from "@/lib/formatos";
import { formatarMoeda } from "@/lib/nfse/util";

export default function Inicio() {
  const { escritorioId, empresa, empresas, escritorioNome, ehAdmin } = useApp();
  const { dados, carregando } = useColecaoQ<any>(escritorioId ? `escritorios/${escritorioId}/notas` : null, [empresa?.id], () => [...(empresa ? [where("empresaId", "==", empresa.id)] : []), orderBy("criadoEm", "desc"), limit(100)]);
  const mes = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 7);
  const doMes = dados.filter((n) => n.status === "autorizada" && new Date((n.criadoEm?.toDate?.() || new Date()).getTime() - 3 * 3600e3).toISOString().slice(0, 7) === mes);
  const venc = empresas.filter((e) => e.certificado?.validoAte && new Date(e.certificado.validoAte).getTime() - Date.now() < 30 * 864e5);

  if (!empresas.length) return (<><Titulo titulo={`Olá, ${escritorioNome}`} /><div className="card p-8 text-center"><p className="font-semibold text-brand-900">Comece cadastrando a primeira empresa emissora</p><p className="text-sm text-ink-500 mt-1">Empresa → certificado A1 → emitir uma nota de teste.</p>{ehAdmin && <Link href="/empresas/nova" className="btn-primary mt-4">Cadastrar empresa</Link>}</div></>);
  return (
    <>
      <Titulo titulo={empresa?.razaoSocial || "Início"} sub="Resumo da empresa selecionada" acao={<Link href="/emitir" className="btn-primary">Emitir NFS-e</Link>} />
      {venc.map((e) => <div key={e.id} className="mb-3"><Alerta tom="aviso">Certificado de <b>{e.razaoSocial}</b> vence em {formatarData(e.certificado?.validoAte)}.</Alerta></div>)}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="card p-4"><p className="label">Notas autorizadas no mês</p><p className="text-2xl font-bold text-brand-900">{doMes.length}</p></div>
        <div className="card p-4"><p className="label">Faturado no mês</p><p className="text-2xl font-bold text-brand-900">{formatarMoeda(doMes.reduce((a, n) => a + (n.valor || 0), 0))}</p></div>
        <div className="card p-4"><p className="label">Empresas ativas</p><p className="text-2xl font-bold text-brand-900">{empresas.filter((e) => e.ativo !== false).length}</p></div>
      </div>
      <div className="card"><div className="px-4 py-3 font-semibold text-brand-900 border-b border-black/5">Últimas notas</div>
        {carregando ? <Carregando /> : dados.length === 0 ? <p className="p-6 text-sm text-ink-500">Nenhuma nota emitida ainda.</p> : (
          <ul className="divide-y divide-black/5">{dados.slice(0, 6).map((n) => <li key={n.id}><Link href={`/notas/${n.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-ink-50"><span className="w-14 font-semibold text-brand-800">{n.numeroNfse || "—"}</span><span className="flex-1 truncate">{n.tomador?.nome || "Não identificado"}</span><span className="tabular-nums">{formatarMoeda(n.valor || 0)}</span><SeloStatus status={n.status} /></Link></li>)}</ul>)}
      </div>
    </>
  );
}
