"use client";
import { use, useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileDown, FileCode2, Ban, ExternalLink, RotateCcw, Trash2 } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import { api, baixarArquivo } from "@/lib/api";
import { db } from "@/lib/firebase/client";
import { Alerta, Campo, Carregando, Modal, SeloStatus, Titulo } from "@/components/ui";
import { formatarDataHora, mascaraCpfCnpj } from "@/lib/formatos";
import { formatarMoeda } from "@/lib/nfse/util";
import { DICAS_ERROS } from "@/lib/nfse/providers/nacional/erros";

export default function NotaDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { escritorioId, podeEmitir } = useApp();
  const router = useRouter();
  const [n, setN] = useState<any>(undefined);
  const [msg, setMsg] = useState<{ tom: "ok" | "erro"; t: string } | null>(null);
  const [vincular, setVincular] = useState(false); const [arq, setArq] = useState<{ nome: string; xml: string } | null>(null);
  const [cancel, setCancel] = useState(false); const [motivo, setMotivo] = useState("1"); const [texto, setTexto] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!escritorioId) return; return onSnapshot(doc(db(), `escritorios/${escritorioId}/notas/${id}`), (s) => setN(s.exists() ? { id: s.id, ...s.data() } : null)); }, [escritorioId, id]);
  if (n === undefined) return <Carregando />;
  if (n === null) return <Alerta tom="aviso">Nota não encontrada.</Alerta>;

  const baixar = async (rota: string, nome: string) => { try { await baixarArquivo(`/api/e/${escritorioId}/notas/${id}/${rota}`, nome); } catch (e: any) { setMsg({ tom: "erro", t: e.message }); } };
  async function cancelar() {
    setBusy(true); setMsg(null);
    try { const r = await api(`/api/e/${escritorioId}/notas/${id}/cancelar`, { corpo: { cMotivo: motivo, xMotivo: texto } }); setCancel(false); setMsg({ tom: "ok", t: r.resumo || "Nota cancelada." }); }
    catch (e: any) { setMsg({ tom: "erro", t: e.message + (e.dados?.erros?.[0] ? ` — ${e.dados.erros[0].codigo} ${e.dados.erros[0].descricao}` : "") }); } finally { setBusy(false); }
  }
  async function excluirTentativa() {
    if (!window.confirm("Excluir esta tentativa? Ela não virou nota e os dados digitados serão apagados.")) return;
    setBusy(true); setMsg(null);
    try { await api(`/api/e/${escritorioId}/notas/${id}`, { metodo: "DELETE" }); router.replace("/notas"); }
    catch (e: any) { setMsg({ tom: "erro", t: e.message }); setBusy(false); }
  }
  async function enviarVinculo() {
    if (!arq) return; setBusy(true); setMsg(null);
    try { const r = await api(`/api/e/${escritorioId}/notas/${id}/vincular`, { corpo: { xml: arq.xml } }); setVincular(false); setArq(null); setMsg({ tom: "ok", t: r.resumo || "XML vinculado." }); }
    catch (e: any) { setMsg({ tom: "erro", t: e.message }); } finally { setBusy(false); }
  }
  const nome = n.numeroNfse || id;
  return (
    <div className="space-y-5 max-w-3xl">
      <Titulo titulo={n.numeroNfse ? `NFS-e nº ${n.numeroNfse}` : "Nota sem número"} sub={`${n.empresaNome} · ${formatarDataHora(n.criadoEm)}`} acao={<SeloStatus status={n.status} />} />
      {msg && <Alerta tom={msg.tom}>{msg.t}</Alerta>}
      <div className="card p-5 grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <div><p className="label">Tomador</p>{n.tomador?.nome || "Não identificado"} <span className="text-ink-500">{n.tomador?.cpfCnpj && mascaraCpfCnpj(n.tomador.cpfCnpj)}</span></div>
        <div><p className="label">Valor</p><b className="text-brand-900 text-lg">{formatarMoeda(n.valor || 0)}</b>{n.issRetido && <span className="text-xs text-ink-500"> · ISS retido</span>}</div>
        <div className="sm:col-span-2"><p className="label">Serviço</p>{n.emissor === "paulistana" ? <>Código {n.servico?.codigoServico} da Prefeitura <span className="text-ink-500">· ISS {n.aliquotaIss}%{n.tipoRetencaoPisCofins && n.tipoRetencaoPisCofins !== "0" ? ` · retenção PIS/COFINS/CSLL tipo ${n.tipoRetencaoPisCofins}${n.retencoes ? ` (R$ ${(n.retencoes.pis + n.retencoes.cofins + n.retencoes.csll).toFixed(2).replace(".", ",")})` : ""}` : ""}{n.retencoes?.irrf > 0 ? ` · IRRF R$ ${n.retencoes.irrf.toFixed(2).replace(".", ",")}` : ""}</span></> : <>{n.servico?.cTribNac} — {n.servico?.descricao} <span className="text-ink-500">(compl. {n.servico?.cTribMun || "—"})</span>{n.irrfValor > 0 && <span className="text-ink-500"> · IRRF retido R$ {n.irrfValor.toFixed(2).replace(".", ",")}</span>}</>}</div>
        <div className="sm:col-span-2"><p className="label">Discriminação</p><p className="whitespace-pre-wrap">{n.discriminacao}</p></div>
        {n.chaveAcesso && <div className="sm:col-span-2"><p className="label">Chave de acesso</p><p className="font-mono text-xs break-all">{n.chaveAcesso}</p></div>}
        <div><p className="label">Ambiente</p>{n.ambiente === "producao" ? "Produção" : "Produção restrita (teste)"}</div>
        {n.status === "cancelada" && <div><p className="label">Cancelamento</p>{n.cancelamento?.xMotivo || "—"}</div>}
      </div>
      {n.status === "validada" && <Alerta tom="info">{n.resumo}</Alerta>}
      {n.emissor === "paulistana" && n.status === "autorizada" && <Alerta tom="info">Nota emitida pela Nota Paulistana (Prefeitura). O PDF oficial é aberto no portal da Prefeitura.</Alerta>}
      {n.erros?.length > 0 && n.status !== "autorizada" && (
        <Alerta tom="erro"><p className="font-semibold mb-1">{n.resumo}</p><ul className="space-y-1.5">{n.erros.map((e: any, i: number) => <li key={i}><b>{e.codigo}</b> {e.descricao} {e.complemento && <span className="text-xs">({e.complemento})</span>}{DICAS_ERROS[e.codigo] && <span className="block text-xs">💡 {DICAS_ERROS[e.codigo]}</span>}</li>)}</ul></Alerta>
      )}
      <div className="flex flex-wrap gap-2">
        {n.linkPrefeitura && <a className="btn-secondary" href={n.linkPrefeitura} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Abrir na Prefeitura (PDF)</a>}
        {n.xmlNfse && <button className="btn-secondary" onClick={() => baixar("danfse", `${nome}.pdf`)}><FileDown size={15} /> Baixar PDF (DANFSe)</button>}
        {n.xmlNfse && <button className="btn-secondary" onClick={() => baixar("xml?tipo=nfse", `${nome}-nfse.xml`)}><FileCode2 size={15} /> XML da NFS-e</button>}
        {n.xmlRetorno && <button className="btn-secondary" onClick={() => baixar("xml?tipo=retorno", `${nome}-retorno.xml`)}><FileCode2 size={15} /> XML de retorno da Prefeitura</button>}
        {n.xmlDps && <button className="btn-ghost" onClick={() => baixar("xml?tipo=dps", `${nome}-dps.xml`)}>{n.emissor === "paulistana" ? "XML enviado" : "XML da DPS"}</button>}
        {n.xmlEvento && <button className="btn-ghost" onClick={() => baixar("xml?tipo=evento", `${nome}-cancelamento.xml`)}>XML do cancelamento</button>}
        {podeEmitir && (n.status === "rejeitada" || n.status === "erro") && <Link className="btn-primary" href={`/emitir?reenviar=${id}`}><RotateCcw size={15} /> Corrigir e reenviar</Link>}
        {podeEmitir && (n.status === "rejeitada" || n.status === "erro") && <button className="btn-ghost text-red-700" disabled={busy} onClick={excluirTentativa}><Trash2 size={15} /> Excluir tentativa</button>}
        {podeEmitir && (n.status === "rejeitada" || n.status === "erro") && n.emissor !== "paulistana" && <button className="btn-secondary" onClick={() => { setMsg(null); setVincular(true); }}><FileCode2 size={15} /> Já emitida no portal do governo? Vincular o XML</button>}
        {podeEmitir && n.status === "autorizada" && <button className="btn-danger ml-auto" onClick={() => setCancel(true)}><Ban size={15} /> Cancelar nota</button>}
      </div>
      <Modal aberto={vincular} onFechar={() => { setVincular(false); setArq(null); }} titulo="Vincular NFS-e emitida no portal">
        <div className="space-y-4">
          <p className="text-sm text-ink-700">Se esta nota foi emitida diretamente no Emissor Nacional (gov.br), baixe o <b>XML da NFS-e</b> lá e envie aqui. O sistema confere prestador, tomador e valor e passa esta nota para <b>Autorizada</b>, já com o PDF disponível.</p>
          <input type="file" accept=".xml,text/xml,application/xml" className="input" onChange={async (e) => { const f = e.target.files?.[0]; setArq(f ? { nome: f.name, xml: await f.text() } : null); }} />
          {arq && <p className="text-xs text-ink-500">Arquivo: {arq.nome}</p>}
          {msg?.tom === "erro" && <Alerta tom="erro">{msg.t}</Alerta>}
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => { setVincular(false); setArq(null); }}>Voltar</button><button className="btn-primary" disabled={busy || !arq} onClick={enviarVinculo}>{busy ? "Vinculando…" : "Vincular XML"}</button></div>
        </div>
      </Modal>
      <Modal aberto={cancel} onFechar={() => setCancel(false)} titulo="Cancelar NFS-e">
        <div className="space-y-4">
          <Alerta tom="aviso">O cancelamento é um evento fiscal e não pode ser desfeito. Confira os prazos do município.</Alerta>
          <Campo rotulo="Motivo"><select className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)}><option value="1">1 — Erro na emissão</option><option value="2">2 — Serviço não prestado</option><option value="9">9 — Outros</option></select></Campo>
          <Campo rotulo="Justificativa (mín. 15 caracteres)" dica={`${texto.trim().length}/15`}><textarea className="input" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={255} /></Campo>
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setCancel(false)}>Voltar</button><button className="btn-danger" disabled={busy || texto.trim().length < 15} onClick={cancelar}>{busy ? "Cancelando…" : "Confirmar cancelamento"}</button></div>
        </div>
      </Modal>
    </div>
  );
}
