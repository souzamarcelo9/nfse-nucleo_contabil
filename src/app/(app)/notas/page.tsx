"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, ExternalLink, FileDown, RotateCcw, Trash2 } from "lucide-react";
import { where } from "firebase/firestore";
import JSZip from "jszip";
import { useApp } from "@/context/AuthContext";
import { useColecaoQ, orderBy, limit } from "@/lib/useColecao";
import { api, baixarArquivo, salvarBlob } from "@/lib/api";
import { Alerta, Carregando, SeloStatus, Titulo, Vazio } from "@/components/ui";
import { formatarData } from "@/lib/formatos";
import { formatarMoeda } from "@/lib/nfse/util";

export default function Notas() {
  const { escritorioId, empresa, empresas, podeEmitir } = useApp();
  const [todas, setTodas] = useState(false);
  const [status, setStatus] = useState(""); const [q, setQ] = useState("");
  const [de, setDe] = useState(""); const [ate, setAte] = useState("");
  const [zipando, setZipando] = useState(false); const [msg, setMsg] = useState("");
  const { dados, carregando, erro } = useColecaoQ<any>(escritorioId ? `escritorios/${escritorioId}/notas` : null, [todas, empresa?.id], () => [...(todas || !empresa ? [] : [where("empresaId", "==", empresa.id)]), orderBy("criadoEm", "desc"), limit(300)]);

  const lista = useMemo(() => dados.filter((n) => {
    if (status && n.status !== status) return false;
    const d = n.criadoEm?.toDate?.(); const iso = d ? new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10) : "";
    if (de && iso < de) return false; if (ate && iso > ate) return false;
    const s = q.trim().toLowerCase();
    return !s || [n.tomador?.nome, n.tomador?.cpfCnpj, n.numeroNfse, n.empresaNome].some((v) => String(v || "").toLowerCase().includes(s));
  }), [dados, status, q, de, ate]);
  const total = lista.filter((n) => n.status === "autorizada").reduce((a, n) => a + (n.valor || 0), 0);
  const nAut = lista.filter((n) => n.status === "autorizada").length;
  const nPend = lista.filter((n) => n.status === "rejeitada" || n.status === "erro").length;

  async function baixarPdf(n: any) {
    setMsg("");
    try { await baixarArquivo(`/api/e/${escritorioId}/notas/${n.id}/danfse`, `DANFSe-${n.numeroNfse || n.id}.pdf`); } catch (e: any) { setMsg(e.message); }
  }
  async function exportarXml() {
    const alvo = lista.filter((n) => n.status === "autorizada" || n.status === "cancelada");
    if (!alvo.length) return setMsg("Nenhuma nota autorizada/cancelada no filtro.");
    setZipando(true); setMsg("");
    try {
      const zip = new JSZip(); let falhas = 0;
      for (const n of alvo) {
        try { const b = await api<Blob>(`/api/e/${escritorioId}/notas/${n.id}/xml?tipo=nfse`, { blob: true }); zip.file(`${n.empresaCnpj}/${n.numeroNfse || n.id}-nfse.xml`, b); } catch { falhas++; }
      }
      salvarBlob(await zip.generateAsync({ type: "blob" }), `nfse-xml-${new Date().toISOString().slice(0, 10)}.zip`);
      if (falhas) setMsg(`${falhas} nota(s) sem XML disponível ficaram de fora.`);
    } finally { setZipando(false); }
  }

  const tentativas = lista.filter((n) => n.status === "rejeitada" || n.status === "erro");
  async function excluir(alvo: any[]) {
    if (!alvo.length) return;
    const texto = alvo.length === 1 ? "Excluir esta tentativa? Ela não virou nota e os dados digitados serão apagados." : `Excluir ${alvo.length} tentativas rejeitadas/com erro da lista? Notas emitidas não são afetadas.`;
    if (!window.confirm(texto)) return;
    setMsg(""); let falhas = 0;
    for (const n of alvo) { try { await api(`/api/e/${escritorioId}/notas/${n.id}`, { metodo: "DELETE" }); } catch { falhas++; } }
    if (falhas) setMsg(`${falhas} tentativa(s) não puderam ser excluídas.`);
  }

  return (
    <>
      <Titulo titulo="Notas emitidas" sub={todas ? "Todas as empresas do escritório" : empresa?.razaoSocial} acao={<button className="btn-secondary" onClick={exportarXml} disabled={zipando}><Download size={15} /> {zipando ? "Gerando ZIP…" : "Exportar XMLs (ZIP)"}</button>} />
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        <div className="card p-4"><p className="label">Notas autorizadas</p><p className="text-2xl font-bold text-brand-900">{nAut}</p></div>
        <div className="card p-4"><p className="label">Valor autorizado</p><p className="text-2xl font-bold text-brand-900">{formatarMoeda(total)}</p></div>
        <div className="card p-4"><p className="label">Rejeitadas / com erro</p><p className={`text-2xl font-bold ${nPend ? "text-red-700" : "text-brand-900"}`}>{nPend}</p></div>
      </div>
      <div className="card p-4 mb-4 grid sm:grid-cols-5 gap-3 items-end">
        <input className="input sm:col-span-2" placeholder="Buscar tomador, CPF/CNPJ ou número" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos os status</option><option value="autorizada">Autorizadas</option><option value="cancelada">Canceladas</option><option value="rejeitada">Rejeitadas</option><option value="erro">Falhas</option></select>
        <input className="input" type="date" value={de} onChange={(e) => setDe(e.target.value)} aria-label="De" />
        <input className="input" type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até" />
        {empresas.length > 1 && <label className="text-sm flex items-center gap-2 sm:col-span-5"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Mostrar todas as empresas</label>}
      </div>
      {msg && <div className="mb-3"><Alerta tom="aviso">{msg}</Alerta></div>}
      {erro && <Alerta tom="erro">{erro}</Alerta>}
      <div className="card overflow-x-auto">
        {carregando ? <Carregando /> : lista.length === 0 ? <Vazio titulo="Nenhuma nota encontrada" /> : (
          <table className="w-full"><thead><tr><th className="th">Nº</th><th className="th">Data</th>{todas && <th className="th">Empresa</th>}<th className="th">Tomador</th><th className="th text-right">Valor</th><th className="th">Status</th><th className="th text-center">PDF / Ações</th></tr></thead>
            <tbody>{lista.map((n) => (
              <tr key={n.id} className="hover:bg-ink-50">
                <td className="td"><Link className="font-semibold text-brand-800 hover:underline" href={`/notas/${n.id}`}>{n.numeroNfse || "—"}</Link></td>
                <td className="td">{formatarData(n.criadoEm)}</td>
                {todas && <td className="td">{n.empresaNome}</td>}
                <td className="td">{n.tomador?.nome || "Não identificado"}</td>
                <td className="td text-right tabular-nums">{formatarMoeda(n.valor || 0)}</td>
                <td className="td"><SeloStatus status={n.status} /></td>
                <td className="td text-center">{(n.status === "autorizada" || n.status === "cancelada") && (n.xmlNfse
                  ? <button type="button" className="p-1.5 rounded-md text-brand-800 hover:bg-brand-50" title="Baixar PDF (DANFSe)" aria-label="Baixar PDF" onClick={() => baixarPdf(n)}><FileDown size={16} /></button>
                  : n.linkPrefeitura ? <a className="inline-flex p-1.5 rounded-md text-brand-800 hover:bg-brand-50" href={n.linkPrefeitura} target="_blank" rel="noopener noreferrer" title="Abrir PDF na Prefeitura" aria-label="Abrir PDF na Prefeitura"><ExternalLink size={16} /></a> : null)}
                  {podeEmitir && (n.status === "rejeitada" || n.status === "erro") && <span className="inline-flex gap-1">
                    <Link className="inline-flex p-1.5 rounded-md text-brand-800 hover:bg-brand-50" href={`/emitir?reenviar=${n.id}`} title="Corrigir e reenviar" aria-label="Corrigir e reenviar"><RotateCcw size={16} /></Link>
                    <button type="button" className="p-1.5 rounded-md text-red-700 hover:bg-red-50" title="Excluir tentativa" aria-label="Excluir tentativa" onClick={() => excluir([n])}><Trash2 size={16} /></button>
                  </span>}</td>
              </tr>))}</tbody></table>
        )}
      </div>
      {podeEmitir && tentativas.length > 1 && <div className="mt-3"><button className="btn-ghost text-red-700" onClick={() => excluir(tentativas)}><Trash2 size={15} /> Limpar {tentativas.length} tentativas rejeitadas/com erro desta lista</button></div>}
      {lista.length > 0 && <p className="text-xs text-ink-500 mt-2">{lista.length} nota(s) · autorizadas somam {formatarMoeda(total)} (últimas 300 carregadas)</p>}
    </>
  );
}
