"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Timestamp, where } from "firebase/firestore";
import { useApp } from "@/context/AuthContext";
import { useColecaoQ, orderBy, limit } from "@/lib/useColecao";
import { salvarBlob } from "@/lib/api";
import { Alerta, Carregando, Titulo } from "@/components/ui";
import { agrupar, gerarCsv, montarLinhas, type Agrupado } from "@/lib/nfse/relatorios";
import { formatarMoeda } from "@/lib/nfse/util";
import { hojeSaoPaulo } from "@/lib/formatos";

const ABAS = ["Faturamento", "Por cliente", "Por serviço", "Tributos destacados"] as const;
const mesAtual = () => hojeSaoPaulo().slice(0, 8) + "01";

function Tabela({ itens, rotulo, tributos }: { itens: Agrupado[]; rotulo: string; tributos?: boolean }) {
  if (!itens.length) return <p className="p-6 text-sm text-ink-500">Sem notas autorizadas no período.</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">{rotulo}</th><th className="th text-right">Notas</th><th className="th text-right">Valor</th>{tributos && <><th className="th text-right">ISS</th><th className="th text-right">IBS</th><th className="th text-right">CBS</th></>}</tr></thead>
      <tbody>{itens.map((g) => <tr key={g.chave}><td className="td">{g.rotulo}</td><td className="td text-right tabular-nums">{g.qtd}</td><td className="td text-right tabular-nums">{formatarMoeda(g.valor)}</td>{tributos && <><td className="td text-right tabular-nums">{formatarMoeda(g.iss)}</td><td className="td text-right tabular-nums">{formatarMoeda(g.ibs)}</td><td className="td text-right tabular-nums">{formatarMoeda(g.cbs)}</td></>}</tr>)}</tbody></table></div>
  );
}

export default function Relatorios() {
  const { escritorioId, empresa, empresas } = useApp();
  const [de, setDe] = useState(mesAtual()); const [ate, setAte] = useState(hojeSaoPaulo());
  const [todas, setTodas] = useState(false); const [aba, setAba] = useState<(typeof ABAS)[number]>("Faturamento");
  const [amb, setAmb] = useState<"" | "producao" | "homologacao">("");
  const ambiente = amb || empresa?.ambiente || "homologacao";

  // Consulta só por período (sem índice composto); empresa e ambiente filtram no navegador.
  const { dados, carregando, erro } = useColecaoQ<any>(escritorioId ? `escritorios/${escritorioId}/notas` : null, [de, ate], () => [
    where("criadoEm", ">=", Timestamp.fromDate(new Date(`${de}T00:00:00-03:00`))), where("criadoEm", "<=", Timestamp.fromDate(new Date(`${ate}T23:59:59-03:00`))), orderBy("criadoEm", "desc"), limit(1000)]);

  const linhas = useMemo(() => montarLinhas(dados).filter((l) => l.ambiente === ambiente && (todas || !empresa || l.empresaCnpj === empresa.cnpj)), [dados, ambiente, todas, empresa]);
  const ativas = linhas.filter((l) => !l.cancelada);
  const soma = (f: (l: (typeof linhas)[number]) => number) => ativas.reduce((a, l) => a + f(l), 0);
  const porMes = useMemo(() => agrupar(linhas, (l) => [l.competencia.slice(0, 7), l.competencia ? l.competencia.slice(5, 7) + "/" + l.competencia.slice(0, 4) : "Sem competência"]).sort((a, b) => b.chave.localeCompare(a.chave)), [linhas]);
  const porCliente = useMemo(() => agrupar(linhas, (l) => [l.tomadorDoc || l.tomador, l.tomador]).sort((a, b) => b.valor - a.valor), [linhas]);
  const porServico = useMemo(() => agrupar(linhas, (l) => [l.cTribNac, `${l.cTribNac.replace(/^(\d{2})(\d{2})(\d{2})$/, "$1.$2.$3")} — ${l.servico.slice(0, 80)}`]).sort((a, b) => b.valor - a.valor), [linhas]);
  const semIbs = ativas.length > 0 && !ativas.some((l) => l.temIbsCbs);

  return (
    <>
      <Titulo titulo="Relatórios" sub={todas ? "Todas as empresas" : empresa?.razaoSocial} acao={<button className="btn-secondary" disabled={!linhas.length} onClick={() => salvarBlob(new Blob([gerarCsv(linhas)], { type: "text/csv;charset=utf-8" }), `notas-${de}-a-${ate}.csv`)}><Download size={15} /> Exportar CSV</button>} />
      <div className="card p-4 mb-4 grid sm:grid-cols-4 gap-3 items-end">
        <label><span className="label">De</span><input className="input" type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} /></label>
        <label><span className="label">Até</span><input className="input" type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} /></label>
        <label><span className="label">Ambiente</span><select className="input" value={ambiente} onChange={(e) => setAmb(e.target.value as any)}><option value="producao">Produção</option><option value="homologacao">Produção restrita (teste)</option></select></label>
        {empresas.length > 1 && <label className="text-sm flex items-center gap-2 pb-2"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Todas as empresas</label>}
      </div>
      {erro && <Alerta tom="erro">{erro}</Alerta>}
      {dados.length >= 1000 && <div className="mb-3"><Alerta tom="aviso">Mais de 1.000 notas no período: reduza o intervalo para ver tudo.</Alerta></div>}
      {carregando ? <Carregando /> : (<>
        <div className="grid sm:grid-cols-4 gap-4 mb-5">
          <div className="card p-4"><p className="label">Notas autorizadas</p><p className="text-2xl font-bold text-brand-900">{ativas.length}</p>{linhas.length > ativas.length && <p className="text-xs text-ink-500">{linhas.length - ativas.length} cancelada(s) fora da soma</p>}</div>
          <div className="card p-4"><p className="label">Valor dos serviços</p><p className="text-2xl font-bold text-brand-900">{formatarMoeda(soma((l) => l.valor))}</p></div>
          <div className="card p-4"><p className="label">ISS destacado</p><p className="text-2xl font-bold text-brand-900">{formatarMoeda(soma((l) => l.iss))}</p></div>
          <div className="card p-4"><p className="label">IBS + CBS destacados</p><p className="text-2xl font-bold text-brand-900">{formatarMoeda(soma((l) => l.ibs + l.cbs))}</p></div>
        </div>
        {semIbs && <div className="mb-4"><Alerta tom="info">Nenhuma nota deste período traz IBS/CBS destacados no XML devolvido pela Sefin (o DPS emitido ainda não envia esses grupos; no Simples Nacional o ISS também vem embutido no DAS). Quando as notas passarem a trazer, os valores aparecem aqui automaticamente.</Alerta></div>}
        <div className="flex gap-1 mb-3 border-b border-black/10">{ABAS.map((a) => <button key={a} onClick={() => setAba(a)} className={`px-4 py-2 text-sm font-semibold -mb-px border-b-2 ${aba === a ? "border-brand-600 text-brand-800" : "border-transparent text-ink-500 hover:text-ink-900"}`}>{a}</button>)}</div>
        <div className="card">
          {aba === "Faturamento" && <Tabela itens={porMes} rotulo="Competência" />}
          {aba === "Por cliente" && <Tabela itens={porCliente} rotulo="Cliente" />}
          {aba === "Por serviço" && <Tabela itens={porServico} rotulo="Serviço" />}
          {aba === "Tributos destacados" && <Tabela itens={porMes} rotulo="Competência" tributos />}
        </div>
      </>)}
    </>
  );
}
