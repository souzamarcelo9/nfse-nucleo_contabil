"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Check, Search } from "lucide-react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useApp } from "@/context/AuthContext";
import { useColecao } from "@/lib/useColecao";
import { api } from "@/lib/api";
import { db } from "@/lib/firebase/client";
import ServicoPicker from "@/components/ServicoPicker";
import { Alerta, Campo, Modal, Titulo } from "@/components/ui";
import { hojeSaoPaulo, mascaraCpfCnpj } from "@/lib/formatos";
import { formatarMoeda, validarCpfCnpj } from "@/lib/nfse/util";
import { formatarCodigoServico, servicoPorCodigo, type ServicoNacional } from "@/lib/nfse/servicos";
import { AMBIENTES } from "@/lib/nfse/types";
import { DICAS_ERROS } from "@/lib/nfse/providers/nacional/erros";

const PASSOS = ["Pessoas", "Serviço", "Valores", "Revisão"];
const novoId = () => (crypto.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").padEnd(24, "0");

export default function Emitir() {
  const { escritorioId, empresa, podeEmitir } = useApp();
  const clientes = useColecao<any>(escritorioId ? `escritorios/${escritorioId}/clientes` : null);
  const [passo, setPasso] = useState(0);
  const chave = useRef(novoId());
  const [t, setT] = useState({ cpfCnpj: "", nome: "", email: "", fone: "" });
  const [serv, setServ] = useState<ServicoNacional | null>(null);
  const [cTribMun, setCTribMun] = useState<string | null>(null);
  const [disc, setDisc] = useState(""); const [valor, setValor] = useState(""); const [issRetido, setIssRetido] = useState(false);
  const [dCompet, setDCompet] = useState(hojeSaoPaulo());
  const [salvarCliente, setSalvarCliente] = useState(true);
  const [busy, setBusy] = useState(false); const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<any>(null);
  const [conf, setConf] = useState<{ tom: "ok" | "aviso" | "erro"; t: string } | null>(null);
  const [busca, setBusca] = useState("");
  const [confirmar, setConfirmar] = useState(false);

  // Valores iniciais a partir da empresa (serviço padrão) — uma única vez.
  const iniciou = useRef(false);
  if (empresa && !iniciou.current) {
    iniciou.current = true;
    const s = empresa.cTribNacPadrao ? servicoPorCodigo(empresa.cTribNacPadrao) : undefined;
    if (s) setServ(s);
  }
  const mun = cTribMun ?? empresa?.cTribMunPadrao ?? "";
  const sugestoes = useMemo(() => {
    const q = busca.trim().toLowerCase(); if (q.length < 2) return [];
    return clientes.dados.filter((c) => (c.nome || "").toLowerCase().includes(q) || (c.cpfCnpj || "").includes(q.replace(/\D/g, "") || "§")).slice(0, 6);
  }, [busca, clientes.dados]);

  if (!empresa) return <Alerta tom="aviso">Cadastre uma empresa emissora em <Link className="underline" href="/empresas">Empresas</Link> para emitir notas.</Alerta>;
  if (!podeEmitir) return <Alerta tom="aviso">Seu perfil é somente leitura.</Alerta>;
  if (empresa.certificado?.status !== "configurado") return <Alerta tom="aviso">A empresa <b>{empresa.razaoSocial}</b> ainda não tem certificado. <Link className="underline" href={`/empresas/${empresa.id}`}>Importar certificado</Link>.</Alerta>;

  const doc = t.cpfCnpj.replace(/\D/g, "");
  const valorNum = Number(valor.replace(/\./g, "").replace(",", ".")) || 0;
  const valida = [
    () => (!doc || validarCpfCnpj(doc)) && (!doc || t.nome.trim().length > 1) ? "" : "Confira o CPF/CNPJ e o nome do tomador.",
    () => (serv ? "" : "Escolha o serviço."),
    () => (valorNum > 0 && disc.trim() && /^\d{3}$/.test(mun) ? "" : "Informe valor, discriminação e o código complementar (3 dígitos)."),
    () => "",
  ];
  function avancar() { const m = valida[passo](); if (m) return setErro(m); setErro(""); setPasso((p) => p + 1); }

  async function conferir() {
    if (!serv) return; setConf(null);
    try {
      const r = await api(`/api/e/${escritorioId}/empresas/${empresa!.id}/conferir`, { corpo: { cTribNac: serv.c, cTribMun: mun } });
      const aliq = r.aliquotas?.[0]?.aliq;
      setConf(r.habilitado
        ? { tom: "ok", t: `Código reconhecido pelo município${aliq != null ? ` (alíquota ISS ${aliq}%)` : ""}.` }
        : { tom: "aviso", t: `O município não retornou parametrização para este código (HTTP ${r.http}${r.mensagem ? `: ${r.mensagem}` : ""}). Pode ser só a consulta; a emissão confirma.` });
      } catch (e: any) { setConf({ tom: "erro", t: e.message }); }
  }
  function aplicarCliente(c: any) { setT({ cpfCnpj: c.cpfCnpj || "", nome: c.nome || "", email: c.email || "", fone: c.telefone || "" }); setBusca(""); }
  async function consultarCnpj() {
    try { const r = await api(`/api/consulta/cnpj?cnpj=${doc}`); setT((x) => ({ ...x, nome: r.razaoSocial || x.nome, email: x.email || r.email || "" })); } catch (e: any) { setErro(e.message); }
  }

  async function emitir() {
    setConfirmar(false); setBusy(true); setErro(""); setResultado(null);
    try {
      const r = await api(`/api/e/${escritorioId}/empresas/${empresa!.id}/emitir`, { corpo: { chaveIdempotencia: chave.current, tomador: { cpfCnpj: doc, nome: t.nome, email: t.email, fone: t.fone }, cTribNac: serv!.c, cTribMun: mun, discriminacao: disc, valor: valorNum, issRetido, dCompet } });
      setResultado(r);
      if (r.status === "autorizada" && salvarCliente && doc && !clientes.dados.some((c) => (c.cpfCnpj || "") === doc)) {
        await addDoc(collection(db(), `escritorios/${escritorioId}/clientes`), { nome: t.nome, cpfCnpj: doc, email: t.email, telefone: t.fone, empresaIds: [empresa!.id], criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), criadoPor: "web" }).catch(() => {});
      }
    } catch (e: any) { setErro(e.message); setResultado(e.dados || null); } finally { setBusy(false); }
  }
  function nova() { chave.current = novoId(); setResultado(null); setPasso(0); setT({ cpfCnpj: "", nome: "", email: "", fone: "" }); setDisc(""); setValor(""); setErro(""); setConf(null); }

  if (resultado?.status === "autorizada") return (
    <div className="card p-8 text-center space-y-4 max-w-xl mx-auto">
      <div className="mx-auto h-12 w-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center"><Check /></div>
      <h1 className="text-xl font-bold text-brand-900">{resultado.resumo}</h1>
      {!AMBIENTES[empresa.ambiente].fiscal && <Alerta tom="aviso">Nota de teste (produção restrita), sem validade fiscal.</Alerta>}
      <div className="flex justify-center gap-3 flex-wrap"><Link href={`/notas/${resultado.notaId}`} className="btn-primary">Ver nota, PDF e XML</Link><button className="btn-secondary" onClick={nova}>Emitir outra</button></div>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto">
      <Titulo titulo="Emitir NFS-e" sub={`${empresa.razaoSocial} · ${AMBIENTES[empresa.ambiente].curto}`} />
      <ol className="flex mb-6 text-xs font-semibold">{PASSOS.map((p, i) => (
        <li key={p} className="flex-1"><div className={`h-1.5 rounded-full ${i <= passo ? "bg-brand-600" : "bg-ink-200"}`} /><span className={`block mt-1.5 ${i === passo ? "text-brand-800" : "text-ink-500"}`}>{i + 1}. {p}</span></li>))}</ol>

      <div className="card p-5 space-y-5">
        {passo === 0 && (<>
          <h2 className="font-semibold text-brand-900">Tomador do serviço</h2>
          <div className="relative"><Search size={15} className="absolute left-3 top-2.5 text-ink-300" /><input className="input !pl-9" placeholder="Buscar cliente cadastrado (nome ou CPF/CNPJ)" value={busca} onChange={(e) => setBusca(e.target.value)} />
            {sugestoes.length > 0 && <ul className="absolute z-10 mt-1 w-full bg-white border border-black/10 rounded-lg shadow-lg">{sugestoes.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-ink-50" onClick={() => aplicarCliente(c)}>{c.nome} <span className="text-xs text-ink-500">{mascaraCpfCnpj(c.cpfCnpj || "")}</span></button></li>)}</ul>}</div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Campo rotulo="CPF / CNPJ" dica="Em branco = tomador não identificado."><div className="flex gap-2"><input className="input" inputMode="numeric" value={mascaraCpfCnpj(t.cpfCnpj)} onChange={(e) => setT({ ...t, cpfCnpj: e.target.value })} />{doc.length === 14 && <button type="button" className="btn-secondary !px-3" onClick={consultarCnpj} title="Buscar razão social"><Search size={15} /></button>}</div></Campo>
            <Campo rotulo="Nome / razão social" className="sm:col-span-2"><input className="input" value={t.nome} onChange={(e) => setT({ ...t, nome: e.target.value })} /></Campo>
            <Campo rotulo="E-mail"><input className="input" type="email" value={t.email} onChange={(e) => setT({ ...t, email: e.target.value })} /></Campo>
            <Campo rotulo="Telefone"><input className="input" value={t.fone} onChange={(e) => setT({ ...t, fone: e.target.value })} /></Campo>
          </div>
          {doc && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={salvarCliente} onChange={(e) => setSalvarCliente(e.target.checked)} /> Salvar este tomador em Clientes</label>}
        </>)}

        {passo === 1 && (<>
          <h2 className="font-semibold text-brand-900">Serviço prestado</h2>
          {serv && <div className="rounded-lg bg-brand-50 border border-brand-100 p-3 text-sm"><span className="font-mono text-xs text-brand-800">{formatarCodigoServico(serv.c)}</span> — {serv.d}</div>}
          <ServicoPicker selecionado={serv?.c} favoritos={empresa.servicosFavoritos} onEscolher={(s) => { setServ(s); setConf(null); }}
            onEscolherFavorito={(f) => { const s = servicoPorCodigo(f.cTribNac); if (s) setServ(s); setCTribMun(f.cTribMun ?? ""); if (f.discriminacao) setDisc(f.discriminacao); if (f.valor) setValor(String(f.valor).replace(".", ",")); setConf(null); }} />
        </>)}

        {passo === 2 && (<>
          <h2 className="font-semibold text-brand-900">Valores e descrição</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <Campo rotulo="Valor do serviço (R$)"><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" /></Campo>
            <Campo rotulo="Data de competência"><input className="input" type="date" max={hojeSaoPaulo()} value={dCompet} onChange={(e) => setDCompet(e.target.value)} /></Campo>
            <Campo rotulo="Cód. complementar municipal" dica="São Paulo exige. 001 = genérico (PJ).">
              <div className="flex gap-2"><input className="input" maxLength={3} inputMode="numeric" value={mun} onChange={(e) => { setCTribMun(e.target.value.replace(/\D/g, "")); setConf(null); }} /><button type="button" className="btn-secondary !px-3 text-xs" onClick={conferir}>Conferir</button></div></Campo>
          </div>
          {conf && <Alerta tom={conf.tom}>{conf.t}</Alerta>}
          <Campo rotulo="Discriminação do serviço" dica={`${disc.length}/1000`}><textarea className="input" rows={5} maxLength={1000} value={disc} onChange={(e) => setDisc(e.target.value)} placeholder="Ex.: Serviços de consultoria prestados em outubro/2026." /></Campo>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={issRetido} onChange={(e) => setIssRetido(e.target.checked)} /> ISS retido pelo tomador</label>
        </>)}

        {passo === 3 && (<>
          <h2 className="font-semibold text-brand-900">Revisão</h2>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div><dt className="label">Prestador</dt><dd>{empresa.razaoSocial}<br /><span className="text-ink-500">{mascaraCpfCnpj(empresa.cnpj)}</span></dd></div>
            <div><dt className="label">Tomador</dt><dd>{t.nome || "Não identificado"}<br /><span className="text-ink-500">{doc ? mascaraCpfCnpj(doc) : ""}</span></dd></div>
            <div className="sm:col-span-2"><dt className="label">Serviço</dt><dd>{serv && `${formatarCodigoServico(serv.c)} — ${serv.d}`} <span className="text-ink-500">(compl. {mun})</span></dd></div>
            <div className="sm:col-span-2"><dt className="label">Discriminação</dt><dd className="whitespace-pre-wrap">{disc}</dd></div>
            <div><dt className="label">Valor</dt><dd className="text-lg font-bold text-brand-900">{formatarMoeda(valorNum)}</dd></div>
            <div><dt className="label">Competência · ISS retido</dt><dd>{dCompet.split("-").reverse().join("/")} · {issRetido ? "Sim" : "Não"}</dd></div>
          </dl>
          {AMBIENTES[empresa.ambiente].fiscal && <Alerta tom="aviso">Ambiente de PRODUÇÃO: esta nota terá validade fiscal.</Alerta>}
        </>)}

        {erro && <Alerta tom="erro">{erro}</Alerta>}
        {resultado?.erros?.length > 0 && (
          <Alerta tom="erro"><ul className="space-y-1.5">{resultado.erros.map((e: any, i: number) => <li key={i}><b>{e.codigo}</b> {e.descricao} {e.complemento && <span className="text-xs">({e.complemento})</span>}{DICAS_ERROS[e.codigo] && <span className="block text-xs mt-0.5">💡 {DICAS_ERROS[e.codigo]}</span>}</li>)}</ul></Alerta>
        )}
        <div className="flex justify-between pt-2">
          <button className="btn-ghost" disabled={passo === 0 || busy} onClick={() => { setErro(""); setPasso((p) => p - 1); }}>Voltar</button>
          {passo < 3 ? <button className="btn-primary" onClick={avancar}>Continuar</button> : <button className="btn-primary" disabled={busy} onClick={() => setConfirmar(true)}>{busy ? "Emitindo…" : "Emitir NFS-e"}</button>}
        </div>
      </div>

      <Modal aberto={confirmar} onFechar={() => setConfirmar(false)} titulo="Confirmar emissão">
        <div className="space-y-4">
          <p className="text-sm">Confirma a emissão da NFS-e de <b>{formatarMoeda(valorNum)}</b> para <b>{t.nome || "tomador não identificado"}</b>{doc ? ` (${mascaraCpfCnpj(doc)})` : ""}, em nome de <b>{empresa.razaoSocial}</b>?</p>
          {AMBIENTES[empresa.ambiente].fiscal
            ? <Alerta tom="aviso">Ambiente de <b>PRODUÇÃO</b>: a nota terá validade fiscal e só poderá ser desfeita por cancelamento.</Alerta>
            : <Alerta tom="info">Produção restrita: nota de teste, sem validade fiscal.</Alerta>}
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setConfirmar(false)}>Voltar</button><button className="btn-primary" autoFocus onClick={emitir}>Sim, emitir</button></div>
        </div>
      </Modal>
    </div>
  );
}
