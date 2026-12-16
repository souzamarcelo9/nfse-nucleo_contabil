"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search } from "lucide-react";
import { addDoc, collection, doc as docFs, getDoc, serverTimestamp } from "firebase/firestore";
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
import { TIPOS_RETENCAO, calcularIrrf, calcularRetencoes } from "@/lib/nfse/providers/paulistana/retencao";
import { EnderecoCampos } from "@/components/EnderecoCampos";
import { BotaoLupa, CartaoCnpj, useConsultaCnpj, type DadosReceita } from "@/components/ConsultaCnpj";
import { EventoCampos } from "@/components/EventoCampos";
import { EVENTO_VAZIO, eventoObrigatorio, normalizarEvento } from "@/lib/nfse/evento";
import { ENDERECO_VAZIO, faltasEnderecoNacional, normalizarEndereco } from "@/lib/nfse/tomador";
import type { AtvEvento, EnderecoTomador, Empresa, ServicoFavorito } from "@/lib/nfse/types";
import { normalizarRetencoesCliente } from "@/lib/nfse/retencoes-cliente";
import { exigeImovel, normalizarImovel } from "@/lib/nfse/imovel";

const PASSOS = ["Pessoas", "Serviço", "Valores", "Revisão"];
const novoId = () => (crypto.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").padEnd(24, "0");

/** Favorito que preenche a nota sozinho: o único favorito, ou o que bate com o serviço padrão da empresa. */
function favoritoPadrao(e: Empresa): ServicoFavorito | undefined {
  const favs = e.servicosFavoritos || [];
  if (favs.length === 1) return favs[0];
  if (e.cTribNacPadrao) return favs.find((f) => f.cTribNac === e.cTribNacPadrao);
  return undefined;
}

export default function Emitir() {
  const { escritorioId, empresa, podeEmitir } = useApp();
  const clientes = useColecao<any>(escritorioId ? `escritorios/${escritorioId}/clientes` : null);
  const [passo, setPasso] = useState(0);
  const chave = useRef(novoId());
  const [t, setT] = useState<{ cpfCnpj: string; nome: string; email: string; fone: string; im: string; end: EnderecoTomador }>({ cpfCnpj: "", nome: "", email: "", fone: "", im: "", end: { ...ENDERECO_VAZIO } });
  const [serv, setServ] = useState<ServicoNacional | null>(null);
  const [ev, setEv] = useState<AtvEvento>({ ...EVENTO_VAZIO });
  const [imCib, setImCib] = useState("");
  const [semIbs, setSemIbs] = useState(false);
  const [retDoCliente, setRetDoCliente] = useState("");
  const [imEnd, setImEnd] = useState<EnderecoTomador>({ ...ENDERECO_VAZIO });
  const [codigos, setCodigos] = useState<{ lista: { c: string; aliquota: number | null }[]; parcial: boolean; doCache: boolean } | null>(null);
  const [buscandoCodigos, setBuscandoCodigos] = useState(false);
  const [cTribMun, setCTribMun] = useState<string | null>(null);
  const [disc, setDisc] = useState(""); const [valor, setValor] = useState(""); const [issRetido, setIssRetido] = useState(false);
  const [dCompet, setDCompet] = useState(hojeSaoPaulo());
  const [salvarCliente, setSalvarCliente] = useState(true);
  const [busy, setBusy] = useState(false); const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<any>(null);
  const [conf, setConf] = useState<{ tom: "ok" | "aviso" | "erro"; t: string } | null>(null);
  const [busca, setBusca] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  // Nota Paulistana: códigos do serviço e da Reforma Tributária (padrões vêm da empresa) + tipo de retenção.
  const [pau, setPau] = useState<{ codigoServico: string; aliquota: string; nbs: string; cClassTrib: string; cIndOp: string } | null>(null);
  const [irrfPerc, setIrrfPerc] = useState<string | null>(null);
  const [tipoRet, setTipoRet] = useState<string | null>(null);

  // Reenvio: /emitir?reenviar=<id> abre o formulário já preenchido com os dados de uma tentativa rejeitada.
  const [reenvio, setReenvio] = useState<{ id: string; erros: any[]; resumo: string; numero?: string } | null>(null);
  const [avisoReenvio, setAvisoReenvio] = useState("");
  const reenvioFeito = useRef(false);
  useEffect(() => {
    if (!escritorioId || !empresa || reenvioFeito.current) return;
    const id = new URLSearchParams(window.location.search).get("reenviar");
    if (!id) return;
    reenvioFeito.current = true;
    getDoc(docFs(db(), `escritorios/${escritorioId}/notas/${id}`)).then((s) => {
      const n: any = s.data();
      if (!n || (n.status !== "rejeitada" && n.status !== "erro")) { setAvisoReenvio("Essa tentativa não está mais disponível para reenvio."); return; }
      if (n.empresaId !== empresa.id) { setAvisoReenvio(`Essa nota é da empresa ${n.empresaNome}. Selecione-a no topo da página e abra o reenvio de novo.`); return; }
      const tm = n.tomador || {};
      setT({ cpfCnpj: mascaraCpfCnpj(tm.cpfCnpj || ""), nome: tm.nome || "", email: tm.email || "", fone: tm.fone || "", im: tm.inscricaoMunicipal || "", end: { ...ENDERECO_VAZIO, ...(tm.endereco || {}) } });
      setDisc(n.discriminacao || ""); setValor(n.valor ? String(n.valor).replace(".", ",") : ""); setIssRetido(n.issRetido === true);
      if (n.competencia) setDCompet(n.competencia);
      if (n.emissor === "paulistana") {
        const x = n.paulistana;
        if (x) { setPau({ codigoServico: x.codigoServico || "", aliquota: String(x.aliquota ?? ""), nbs: x.nbs || "", cClassTrib: x.cClassTrib || "", cIndOp: x.cIndOp || "" }); setTipoRet(x.tipoRetencao ?? "0"); setIrrfPerc(String(x.irrfPerc ?? "")); }
        else if (n.servico?.codigoServico) setPau((a) => a && { ...a, codigoServico: n.servico.codigoServico });
      } else {
        const sv = n.servico?.cTribNac ? servicoPorCodigo(n.servico.cTribNac) : undefined; if (sv) setServ(sv);
        // E0314: o código municipal usado foi o motivo da rejeição — volta em branco (campo opcional) para a pessoa escolher o certo.
        const errouMun = (n.erros || []).some((e: any) => e.codigo === "E0314");
        setIrrfPerc(String(n.irrfPerc ?? ""));
        setCTribMun(errouMun ? "" : n.servico?.cTribMun || "");
        if (n.atvEvento) setEv({ ...EVENTO_VAZIO, ...n.atvEvento });
        if (n.semIbsCbs) setSemIbs(true);
        if (n.imovel) { setImCib(n.imovel.cib || ""); setImEnd({ ...ENDERECO_VAZIO, cep: n.imovel.cep || "", logradouro: n.imovel.logradouro || "", numero: n.imovel.numero || "", complemento: n.imovel.complemento || "", bairro: n.imovel.bairro || "" }); }
      }
      setReenvio({ id, erros: n.erros || [], resumo: n.resumo || "", numero: n.numeroNfse });
      setPasso(3);
    }).catch(() => setAvisoReenvio("Não foi possível abrir a tentativa para reenvio."));
  }, [escritorioId, empresa?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Valores iniciais a partir da empresa (serviço padrão) — uma única vez.
  const iniciou = useRef(false);
  if (empresa && !iniciou.current) {
    iniciou.current = true;
    const s = empresa.cTribNacPadrao ? servicoPorCodigo(empresa.cTribNacPadrao) : undefined;
    if (s) setServ(s);
    const c = empresa.paulistana;
    const fav = favoritoPadrao(empresa);
    if (fav) { // texto padrão do favorito já vem preenchido (Nacional e Paulistana)
      if (fav.discriminacao) setDisc(fav.discriminacao);
      if (fav.valor) setValor(String(fav.valor).replace(".", ","));
      if (!s && empresa.emissor !== "paulistana") { const sf = servicoPorCodigo(fav.cTribNac); if (sf) setServ(sf); if (fav.cTribMun) setCTribMun(fav.cTribMun); }
    }
    if (empresa.emissor === "paulistana") setPau({ codigoServico: c?.codigoServico || "", aliquota: String(c?.aliquota ?? 2), nbs: c?.nbs || "", cClassTrib: c?.cClassTrib || "", cIndOp: c?.cIndOp || "" });
  }
  const ePau = empresa?.emissor === "paulistana";
  const mun = cTribMun ?? (serv ? empresa?.cTribMunUsado?.[`s${serv.c}`] : undefined) ?? empresa?.cTribMunPadrao ?? "";
  const sugestoes = useMemo(() => {
    const q = busca.trim().toLowerCase(); if (q.length < 2) return [];
    return clientes.dados.filter((c) => (c.nome || "").toLowerCase().includes(q) || (c.cpfCnpj || "").includes(q.replace(/\D/g, "") || "§")).slice(0, 6);
  }, [busca, clientes.dados]);

  if (!empresa) return <Alerta tom="aviso">Cadastre uma empresa emissora em <Link className="underline" href="/empresas">Empresas</Link> para emitir notas.</Alerta>;
  if (!podeEmitir) return <Alerta tom="aviso">Seu perfil é somente leitura.</Alerta>;
  if (empresa.certificado?.status !== "configurado") return <Alerta tom="aviso">A empresa <b>{empresa.razaoSocial}</b> ainda não tem certificado. <Link className="underline" href={`/empresas/${empresa.id}`}>Importar certificado</Link>.</Alerta>;

  const doc = t.cpfCnpj.replace(/\D/g, "");
  const valorNum = Number(valor.replace(/\./g, "").replace(",", ".")) || 0;
  // Retenção de PIS/COFINS/CSLL: só existe para tomador pessoa jurídica; o padrão da empresa vale para PJ.
  const tipoRetEf = doc.length !== 14 ? "0" : tipoRet ?? empresa.paulistana?.retencaoPJ ?? "0";
  const irrfEf = doc.length !== 14 ? 0 : Number(String(irrfPerc ?? (empresa.emissor === "paulistana" ? empresa.paulistana?.irrfPJ : empresa.irrfPJ) ?? 0).replace(",", ".")) || 0;
  const retVal = valorNum > 0 && TIPOS_RETENCAO[tipoRetEf] ? calcularRetencoes(valorNum, tipoRetEf) : { pis: 0, cofins: 0, csll: 0 };
  const retTotal = Math.round((retVal.pis + retVal.cofins + retVal.csll) * 100) / 100;
  const irrfValor = valorNum > 0 ? calcularIrrf(valorNum, irrfEf) : 0;
  const aliqPau = Number(String(pau?.aliquota ?? "").replace(",", "."));
  const pauOk = !!pau && /^\d{5}$/.test(pau.codigoServico) && aliqPau > 0 && aliqPau <= 5 && /^\d{9}$/.test(pau.nbs) && /^\d{6}$/.test(pau.cClassTrib) && /^\d{6}$/.test(pau.cIndOp);
  const valida = [
    () => {
      if (doc && !(validarCpfCnpj(doc) && t.nome.trim().length > 1)) return "Confira o CPF/CNPJ e o nome do tomador.";
      const faltas = ePau ? [] : faltasEnderecoNacional(normalizarEndereco(t.end));
      return faltas.length ? `Endereço do tomador incompleto: informe ${faltas.join(", ")} (ou deixe o endereço em branco).` : "";
    },
    () => {
      if (ePau) return pauOk ? "" : "Informe o código do serviço (5 dígitos), a alíquota do ISS (0,01 a 5%), o NBS (9), o cClassTrib (6) e o cIndOp (6).";
      if (!serv) return "Escolha o serviço.";
      if (eventoObrigatorio(serv)) { try { normalizarEvento(ev); } catch (e: any) { return e.message; } }
      if (exigeImovel(empresa?.ibscbs, semIbs)) {
        try { if (!normalizarImovel({ cib: imCib, cep: imEnd.cep, logradouro: imEnd.logradouro, numero: imEnd.numero, complemento: imEnd.complemento, bairro: imEnd.bairro })) return "Informe o imóvel da operação (CIB ou endereço): o portal nacional exige para este tipo de operação."; }
        catch (e: any) { return e.message; }
      }
      return "";
    },
    () => (valorNum > 0 && disc.trim() && (ePau || mun === "" || /^\d{3}$/.test(mun)) ? "" : ePau ? "Informe o valor e a discriminação." : "Informe valor e discriminação. O código complementar, se usado, tem 3 dígitos."),
    () => "",
  ];
  function avancar() { const m = valida[passo](); if (m) return setErro(m); setErro(""); setPasso((p) => p + 1); }

  async function verCodigos(atualizar = false) {
    if (!serv) return; setCodigos(null); setBuscandoCodigos(true); setConf(null);
    try {
      const r = await api(`/api/e/${escritorioId}/empresas/${empresa!.id}/codigos`, { corpo: { cTribNac: serv.c, atualizar } });
      setCodigos({ lista: r.codigos, parcial: r.parcial, doCache: r.doCache });
      if (r.codigos.length === 0 && !r.parcial) setConf({ tom: "aviso", t: "O município não retornou códigos complementares para este serviço. Deixe o campo em branco." });
    } catch (e: any) { setConf({ tom: "erro", t: e.message }); } finally { setBuscandoCodigos(false); }
  }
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
  function aplicarCliente(c: any) {
    // Retenções padrão do cliente (ex.: hospital retém ISS/IRRF; pessoa física não): pré-carregam, mas continuam editáveis.
    setIssRetido(c.retencoes?.issRetido === true); setIrrfPerc(c.retencoes?.irrfPerc != null ? String(c.retencoes.irrfPerc) : null); setTipoRet(c.retencoes?.tipoRetencao ?? null);
    setRetDoCliente(c.retencoes ? c.nome || "cliente" : "");
    setT({ cpfCnpj: c.cpfCnpj || "", nome: c.nome || "", email: c.email || "", fone: c.telefone || "", im: c.inscricaoMunicipal || "", end: { ...ENDERECO_VAZIO, ...(c.endereco || {}) } }); setBusca(""); }
  const cnpjQ = useConsultaCnpj();
  const usarDadosReceita = (r: DadosReceita) => { setT((x) => ({ ...x, nome: r.razaoSocial || x.nome, email: r.email || x.email, fone: r.telefone || x.fone, end: { ...ENDERECO_VAZIO, ...r.endereco } })); cnpjQ.limpar(); };
  async function emitir() {
    setConfirmar(false); setBusy(true); setErro(""); setResultado(null);
    try {
      const r = await api(`/api/e/${escritorioId}/empresas/${empresa!.id}/emitir`, { corpo: { chaveIdempotencia: chave.current, tomador: { cpfCnpj: doc, nome: t.nome, email: t.email, fone: t.fone, inscricaoMunicipal: t.im, endereco: t.end }, ...(ePau ? { cTribNac: "", paulistana: { codigoServico: pau!.codigoServico, aliquota: aliqPau, tipoRetencao: tipoRetEf, irrfPerc: irrfEf, nbs: pau!.nbs, cClassTrib: pau!.cClassTrib, cIndOp: pau!.cIndOp } } : { cTribNac: serv!.c, cTribMun: mun, irrfPerc: irrfEf, ...(empresa!.ibscbs?.ativo ? { semIbsCbs: semIbs, imovel: semIbs ? undefined : { cib: imCib, cep: imEnd.cep, logradouro: imEnd.logradouro, numero: imEnd.numero, complemento: imEnd.complemento, bairro: imEnd.bairro } } : {}), ...(eventoObrigatorio(serv) ? { atvEvento: ev } : {}) }), discriminacao: disc, valor: valorNum, issRetido, dCompet } });
      setResultado(r);
      if (reenvio && r.status === "autorizada") { // a tentativa rejeitada foi substituída: tira da lista
        await api(`/api/e/${escritorioId}/notas/${reenvio.id}`, { metodo: "DELETE" }).catch(() => {});
        setReenvio(null);
      }
      if (r.status === "autorizada" && salvarCliente && doc && !clientes.dados.some((c) => (c.cpfCnpj || "") === doc)) {
        await addDoc(collection(db(), `escritorios/${escritorioId}/clientes`), { nome: t.nome, cpfCnpj: doc, email: t.email, telefone: t.fone, inscricaoMunicipal: t.im.replace(/\D/g, ""), endereco: normalizarEndereco(t.end) ?? null, retencoes: doc.length === 14 ? normalizarRetencoesCliente({ issRetido, irrfPerc: irrfEf > 0 ? irrfEf : null, tipoRetencao: ePau && tipoRetEf !== "0" ? tipoRetEf : null }) : null, empresaIds: [empresa!.id], criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), criadoPor: "web" }).catch(() => {});
      }
    } catch (e: any) { setErro(e.message); setResultado(e.dados || null); } finally { setBusy(false); }
  }
  function nova() { chave.current = novoId(); setResultado(null); setPasso(0); setT({ cpfCnpj: "", nome: "", email: "", fone: "", im: "", end: { ...ENDERECO_VAZIO } }); { const fp = empresa ? favoritoPadrao(empresa) : undefined; setDisc(fp?.discriminacao || ""); setValor(fp?.valor ? String(fp.valor).replace(".", ",") : ""); } setErro(""); setConf(null); setEv({ ...EVENTO_VAZIO }); setImCib(""); setSemIbs(false); setRetDoCliente(""); setIssRetido(false); setIrrfPerc(null); setTipoRet(null); setImEnd({ ...ENDERECO_VAZIO }); }

  if (resultado?.status === "autorizada" || resultado?.status === "validada") return (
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
        {avisoReenvio && <div className="sm:col-span-2"><Alerta tom="aviso">{avisoReenvio}</Alerta></div>}
        {reenvio && (
          <div className="sm:col-span-2"><Alerta tom="info">
            <b>Reenviando uma nota rejeitada.</b> Os dados da tentativa anterior já estão preenchidos — corrija o que for preciso e emita. Se a nova nota for autorizada, a tentativa rejeitada sai da lista.
            {reenvio.erros.length > 0 && <ul className="mt-1.5 space-y-1">{reenvio.erros.slice(0, 3).map((e: any, k: number) => <li key={k}><b>{e.codigo}</b> {e.descricao}{DICAS_ERROS[e.codigo] ? <span className="block text-xs">{DICAS_ERROS[e.codigo]}</span> : null}</li>)}</ul>}
          </Alerta></div>
        )}
        {passo === 0 && (<>
          <h2 className="font-semibold text-brand-900">Tomador do serviço</h2>
          <div className="relative"><Search size={15} className="absolute left-3 top-2.5 text-ink-300" /><input className="input !pl-9" placeholder="Buscar cliente cadastrado (nome ou CPF/CNPJ)" value={busca} onChange={(e) => setBusca(e.target.value)} />
            {sugestoes.length > 0 && <ul className="absolute z-10 mt-1 w-full bg-white border border-black/10 rounded-lg shadow-lg">{sugestoes.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-ink-50" onClick={() => aplicarCliente(c)}>{c.nome} <span className="text-xs text-ink-500">{mascaraCpfCnpj(c.cpfCnpj || "")}</span></button></li>)}</ul>}</div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Campo rotulo="CPF / CNPJ" dica="Em branco = tomador não identificado."><div className="flex gap-2"><input className="input" inputMode="numeric" value={mascaraCpfCnpj(t.cpfCnpj)} onChange={(e) => { setT({ ...t, cpfCnpj: e.target.value }); cnpjQ.aoDigitar(e.target.value); }} />{doc.length === 14 && <BotaoLupa carregando={cnpjQ.estado.carregando} onClick={() => cnpjQ.buscar(doc)} />}</div></Campo>
            {(cnpjQ.estado.carregando || cnpjQ.estado.dados || cnpjQ.estado.erro) && <div className="sm:col-span-3"><CartaoCnpj estado={cnpjQ.estado} onUsar={usarDadosReceita} onDescartar={cnpjQ.limpar} /></div>}
            <Campo rotulo="Nome / razão social" className="sm:col-span-2"><input className="input" value={t.nome} onChange={(e) => setT({ ...t, nome: e.target.value })} /></Campo>
            <Campo rotulo="E-mail"><input className="input" type="email" value={t.email} onChange={(e) => setT({ ...t, email: e.target.value })} /></Campo>
            <Campo rotulo="Telefone"><input className="input" value={t.fone} onChange={(e) => setT({ ...t, fone: e.target.value })} /></Campo>
          </div>
          <Campo rotulo="Inscrição municipal do tomador (CCM)" dica="Só para tomador estabelecido em São Paulo. Opcional."><input className="input sm:max-w-xs" inputMode="numeric" maxLength={12} value={t.im} onChange={(e) => setT({ ...t, im: e.target.value.replace(/\D/g, "") })} /></Campo>
          <div><span className="label">Endereço do tomador</span><EnderecoCampos valor={t.end} onChange={(end) => setT({ ...t, end })} onErro={setErro} /></div>
          {doc && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={salvarCliente} onChange={(e) => setSalvarCliente(e.target.checked)} /> Salvar este tomador em Clientes</label>}
        </>)}

        {passo === 1 && ePau && pau && (<>
          <h2 className="font-semibold text-brand-900">Serviço prestado (Nota Paulistana)</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <Campo rotulo="Código do serviço (Prefeitura)" dica="5 dígitos. Ex.: 04030 = Medicina e biomedicina."><input className="input" inputMode="numeric" maxLength={5} value={pau.codigoServico} onChange={(e) => setPau({ ...pau, codigoServico: e.target.value.replace(/\D/g, "") })} /></Campo>
            <Campo rotulo="Alíquota do ISS (%)" dica="Entre 0,01 e 5."><input className="input" inputMode="decimal" value={pau.aliquota} onChange={(e) => setPau({ ...pau, aliquota: e.target.value.replace(",", ".") })} /></Campo>
          </div>
          <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-4 space-y-3">
            <p className="text-sm font-semibold text-brand-900">IBS/CBS (Reforma Tributária)</p>
            <div className="grid sm:grid-cols-3 gap-4">
              <Campo rotulo="cClassTrib (6)" dica="Ex.: 200029 saúde humana."><input className="input" inputMode="numeric" maxLength={6} value={pau.cClassTrib} onChange={(e) => setPau({ ...pau, cClassTrib: e.target.value.replace(/\D/g, "") })} /></Campo>
              <Campo rotulo="cIndOp (6)" dica="Ex.: 030101 presencial a PF."><input className="input" inputMode="numeric" maxLength={6} value={pau.cIndOp} onChange={(e) => setPau({ ...pau, cIndOp: e.target.value.replace(/\D/g, "") })} /></Campo>
              <Campo rotulo="NBS (9)" dica="Ex.: 123012100."><input className="input" inputMode="numeric" maxLength={9} value={pau.nbs} onChange={(e) => setPau({ ...pau, nbs: e.target.value.replace(/\D/g, "") })} /></Campo>
            </div>
          </div>
        </>)}

        {passo === 1 && !ePau && (<>
          <h2 className="font-semibold text-brand-900">Serviço prestado</h2>
          {serv && <div className="rounded-lg bg-brand-50 border border-brand-100 p-3 text-sm"><span className="font-mono text-xs text-brand-800">{formatarCodigoServico(serv.c)}</span> — {serv.d}</div>}
          <ServicoPicker selecionado={serv?.c} favoritos={empresa.servicosFavoritos} onEscolher={(s) => { setServ(s); setCTribMun(null); setCodigos(null); setConf(null); }}
            onEscolherFavorito={(f) => { const s = servicoPorCodigo(f.cTribNac); if (s) setServ(s); setCTribMun(f.cTribMun ?? ""); if (f.discriminacao) setDisc(f.discriminacao); if (f.valor) setValor(String(f.valor).replace(".", ",")); setConf(null); }} />
        </>)}

        {passo === 2 && (<>
          <h2 className="font-semibold text-brand-900">Valores e descrição</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <Campo rotulo="Valor do serviço (R$)"><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" /></Campo>
            {!ePau && (<>
            <Campo rotulo="Data de competência"><input className="input" type="date" max={hojeSaoPaulo()} value={dCompet} onChange={(e) => setDCompet(e.target.value)} /></Campo>
            <Campo rotulo="Cód. complementar municipal (opcional)" dica="Deixe em branco se o serviço não exigir. Não sabe o código? Use “Ver códigos”.">
              <div className="flex gap-2"><input className="input" maxLength={3} inputMode="numeric" value={mun} onChange={(e) => { setCTribMun(e.target.value.replace(/\D/g, "")); setConf(null); }} /><button type="button" className="btn-secondary !px-3 text-xs" onClick={conferir} disabled={!mun}>Conferir</button></div></Campo>
            </>)}
          </div>
          {(empresa.servicosFavoritos?.length ?? 0) > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-500">Usar texto do favorito:</span>
              {empresa.servicosFavoritos!.map((f) => (
                <button key={f.id} type="button" className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => { if (f.discriminacao) setDisc(f.discriminacao); if (f.valor) setValor(String(f.valor).replace(".", ",")); if (!ePau) { const sf = servicoPorCodigo(f.cTribNac); if (sf) setServ(sf); setCTribMun(f.cTribMun ?? ""); setConf(null); } }}>{f.apelido}</button>
              ))}
            </div>
          )}
          {!ePau && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn-secondary !px-3 text-xs" onClick={() => verCodigos(false)} disabled={buscandoCodigos}>{buscandoCodigos ? "Consultando o município… (pode levar até 30 s)" : "Ver códigos do município para este serviço"}</button>
                {mun && <button type="button" className="text-xs text-ink-500 underline" onClick={() => { setCTribMun(""); setConf(null); }}>Emitir sem código</button>}
              </div>
              {codigos && codigos.lista.length > 0 && (
                <div className="rounded-lg border border-black/10 bg-white p-3 text-sm">
                  <p className="text-xs text-ink-500 mb-2">Códigos que o município aceita para {serv && formatarCodigoServico(serv.c)}{codigos.doCache ? " (consulta guardada; " : " ("}<button type="button" className="underline" onClick={() => verCodigos(true)}>atualizar</button>). Clique para usar:</p>
                  <div className="flex flex-wrap gap-2">{codigos.lista.map((c) => <button key={c.c} type="button" onClick={() => { setCTribMun(c.c); setConf(null); }} className={`px-3 py-1.5 rounded-full border text-xs ${mun === c.c ? "border-brand-600 bg-brand-50 text-brand-900" : "border-black/10 hover:bg-ink-50"}`}><span className="font-mono">{c.c}</span>{c.aliquota != null && <span className="text-ink-500"> · ISS {c.aliquota}%</span>}</button>)}</div>
                  {codigos.parcial && <p className="text-xs text-amber-700 mt-2">A consulta foi interrompida por tempo; a lista pode estar incompleta. Clique em atualizar para continuar.</p>}
                  <p className="text-xs text-ink-500 mt-2">A lista não diz qual é o certo para o seu caso (ex.: pessoa jurídica ou autônomo): confirme com a contadora na primeira vez. O sistema lembra o último código aceito.</p>
                </div>
              )}
            </div>
          )}
          {conf && <Alerta tom={conf.tom}>{conf.t}</Alerta>}
          {!ePau && eventoObrigatorio(serv) && <EventoCampos valor={ev} onChange={setEv} onErro={setErro} />}
          {!ePau && empresa.ibscbs?.ativo && (
            <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-4 space-y-3">
              <div>
                <p className="font-medium text-sm">Imóvel da operação (IBS/CBS){exigeImovel(empresa.ibscbs, semIbs) && <span className="text-red-700"> *</span>}</p>
                <p className="text-xs text-ink-500">O portal nacional pede o imóvel nas operações imobiliárias. Informe o CIB ou o endereço do imóvel.</p>
              </div>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={semIbs} onChange={(e) => setSemIbs(e.target.checked)} /><span>Ainda não tenho o CIB nem o endereço do imóvel (ex.: terreno ou lote em construção) — <b>emitir sem IBS/CBS</b> nesta nota. O NBS continua sendo informado. Confirme com a contabilidade.</span></label>
              {!semIbs && <>
              <Campo rotulo="CIB — Cadastro Imobiliário Brasileiro (8 caracteres, opcional)"><input className="input sm:max-w-xs" maxLength={8} value={imCib} onChange={(e) => setImCib(e.target.value.toUpperCase())} /></Campo>
              {!imCib && <div><span className="label">Ou o endereço do imóvel</span><EnderecoCampos valor={imEnd} onChange={setImEnd} onErro={setErro} /></div>}
              </>}
            </div>
          )}
          <Campo rotulo="Discriminação do serviço" dica={`${disc.length}/1000`}><textarea className="input" rows={5} maxLength={1000} value={disc} onChange={(e) => setDisc(e.target.value)} placeholder="Ex.: Serviços de consultoria prestados em outubro/2026." /></Campo>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={issRetido} onChange={(e) => setIssRetido(e.target.checked)} /> ISS retido pelo tomador</label>
          {retDoCliente && <p className="text-xs text-ink-500 -mt-1">Retenções carregadas do cadastro de <b>{retDoCliente}</b>. Altere aqui se esta nota for diferente.</p>}
          {ePau && (
            <Campo rotulo="Retenção de PIS/COFINS/CSLL" dica={doc.length === 14 ? "Tomador pessoa jurídica: escolha o tipo de retenção (padrão da empresa já selecionado)." : "Sem retenção: o tomador não é pessoa jurídica (CNPJ)."}>
              <select className="input" disabled={doc.length !== 14} value={tipoRetEf} onChange={(e) => setTipoRet(e.target.value)}>{Object.entries(TIPOS_RETENCAO).map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}</select>
              {retTotal > 0 && <p className="text-xs text-ink-500 mt-1">Calculado sobre o valor bruto (PIS 0,65% · COFINS 3% · CSLL 1%): R$ {String(retTotal.toFixed(2)).replace(".", ",")}. Na nota da Prefeitura o total sai num campo só ("Contribuições Sociais Retidas").</p>}
            </Campo>
          )}
          {(ePau || empresa.regime === "nao_optante") && (
            <Campo rotulo="IRRF retido (%)" dica={doc.length === 14 ? `Tomador pessoa jurídica. Ex.: 1,5 (= R$ ${String(calcularIrrf(valorNum || 0, 1.5).toFixed(2)).replace(".", ",")} neste valor). Deixe 0 se não houver retenção.` : "Sem retenção: o tomador não é pessoa jurídica (CNPJ)."}>
              <div className="flex items-center gap-2"><input className="input sm:max-w-[8rem]" inputMode="decimal" disabled={doc.length !== 14} value={irrfPerc ?? String((ePau ? empresa.paulistana?.irrfPJ : empresa.irrfPJ) ?? "")} onChange={(e) => setIrrfPerc(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" />
                {irrfValor > 0 && <span className="text-sm text-ink-700">= R$ {String(irrfValor.toFixed(2)).replace(".", ",")}</span>}</div>
            </Campo>
          )}
        </>)}

        {passo === 3 && (<>
          <h2 className="font-semibold text-brand-900">Revisão</h2>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div><dt className="label">Prestador</dt><dd>{empresa.razaoSocial}<br /><span className="text-ink-500">{mascaraCpfCnpj(empresa.cnpj)}</span></dd></div>
            <div><dt className="label">Tomador</dt><dd>{t.nome || "Não identificado"}<br /><span className="text-ink-500">{doc ? mascaraCpfCnpj(doc) : ""}</span>{t.end.logradouro && <><br /><span className="text-ink-500">{[t.end.logradouro, t.end.numero, t.end.complemento, t.end.bairro].filter(Boolean).join(", ")} — {[t.end.municipio, t.end.uf].filter(Boolean).join("/")} {t.end.cep}</span></>}</dd></div>
            <div className="sm:col-span-2"><dt className="label">Serviço</dt><dd>{ePau ? `Código ${pau?.codigoServico} da Prefeitura · ISS ${pau?.aliquota}%` : <>{serv && `${formatarCodigoServico(serv.c)} — ${serv.d}`} {mun && <span className="text-ink-500">(compl. {mun})</span>}</>}</dd></div>
            {!ePau && eventoObrigatorio(serv) && <div className="sm:col-span-2"><dt className="label">Evento</dt><dd>{ev.nome} <span className="text-ink-500">({ev.dtIni.split("-").reverse().join("/")} a {ev.dtFim.split("-").reverse().join("/")}{ev.idAtvEvt ? ` · código ${ev.idAtvEvt}` : ev.endereco?.logradouro ? ` · ${[ev.endereco.logradouro, ev.endereco.numero, ev.endereco.bairro].filter(Boolean).join(", ")} — ${[ev.endereco.municipio, ev.endereco.uf].filter(Boolean).join("/")}` : ""})</span></dd></div>}
            <div className="sm:col-span-2"><dt className="label">Discriminação</dt><dd className="whitespace-pre-wrap">{disc}</dd></div>
            <div><dt className="label">Valor</dt><dd className="text-lg font-bold text-brand-900">{formatarMoeda(valorNum)}</dd></div>
            <div><dt className="label">Competência · ISS retido</dt><dd>{ePau ? "data da emissão" : dCompet.split("-").reverse().join("/")} · {issRetido ? "Sim" : "Não"}</dd></div>
            {(ePau || empresa.regime === "nao_optante") && <div className="sm:col-span-2"><dt className="label">Retenções federais</dt><dd>{ePau ? TIPOS_RETENCAO[tipoRetEf]?.rotulo : "PIS/COFINS/CSLL não retidos"}{retTotal > 0 && <span className="text-ink-500"> · R$ {String(retTotal.toFixed(2)).replace(".", ",")}</span>}<br />{irrfValor > 0 ? <>IRRF {String(irrfEf).replace(".", ",")}% · R$ {String(irrfValor.toFixed(2)).replace(".", ",")}</> : <span className="text-ink-500">IRRF não retido</span>}</dd></div>}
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
