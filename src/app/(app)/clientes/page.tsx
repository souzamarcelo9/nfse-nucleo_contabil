"use client";
import { normalizarRetencoesCliente } from "@/lib/nfse/retencoes-cliente";
import { TIPOS_RETENCAO } from "@/lib/nfse/providers/paulistana/retencao";
import { useMemo, useState, useEffect } from "react";
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Plus, Search, Trash2 } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import { useColecao } from "@/lib/useColecao";
import { api } from "@/lib/api";
import { db } from "@/lib/firebase/client";
import { Alerta, Campo, Carregando, Modal, Titulo, Vazio } from "@/components/ui";
import { mascaraCpfCnpj } from "@/lib/formatos";
import { validarCpfCnpj } from "@/lib/nfse/util";
import { EnderecoCampos } from "@/components/EnderecoCampos";
import { BotaoLupa, CartaoCnpj, useConsultaCnpj, type DadosReceita } from "@/components/ConsultaCnpj";
import { ENDERECO_VAZIO, normalizarEndereco, normalizarInscricaoMunicipal } from "@/lib/nfse/tomador";
import type { EnderecoTomador } from "@/lib/nfse/types";

type Cliente = { id: string; nome: string; cpfCnpj: string; email?: string; telefone?: string; observacoes?: string; inscricaoMunicipal?: string; endereco?: Partial<EnderecoTomador>; retencoes?: { issRetido?: boolean; irrfPerc?: number | null; tipoRetencao?: string | null } | null };
const vazio = { nome: "", cpfCnpj: "", email: "", telefone: "", observacoes: "", inscricaoMunicipal: "", endereco: { ...ENDERECO_VAZIO }, issRetido: false, irrfPerc: "", tipoRetencao: "" };

export default function Clientes() {
  const { escritorioId, podeEmitir, ehAdmin, user, empresas } = useApp();
  const { dados, carregando } = useColecao<Cliente>(escritorioId ? `escritorios/${escritorioId}/clientes` : null);
  const [q, setQ] = useState(""); const [edit, setEdit] = useState<(typeof vazio & { id?: string }) | null>(null); const [erro, setErro] = useState(""); const [busy, setBusy] = useState(false);
  const lista = useMemo(() => dados.filter((c) => { const s = q.trim().toLowerCase(); return !s || c.nome?.toLowerCase().includes(s) || (c.cpfCnpj || "").includes(s.replace(/\D/g, "") || "§"); }).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR")), [dados, q]);

  const cnpjQ = useConsultaCnpj();
  useEffect(() => { if (!edit) cnpjQ.limpar(); }, [edit === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const usarDadosReceita = (r: DadosReceita) => { setEdit((x) => ({ ...x!, nome: r.razaoSocial || x!.nome, email: r.email || x!.email, telefone: r.telefone || x!.telefone, endereco: { ...ENDERECO_VAZIO, ...r.endereco } })); cnpjQ.limpar(); };
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro("");
    const d = edit!.cpfCnpj.replace(/\D/g, "");
    if (d && !validarCpfCnpj(d)) return setErro("CPF/CNPJ inválido.");
    let endereco, inscricaoMunicipal, retencoes;
    try { endereco = normalizarEndereco(edit!.endereco); inscricaoMunicipal = normalizarInscricaoMunicipal(edit!.inscricaoMunicipal); retencoes = d.length === 14 ? normalizarRetencoesCliente({ issRetido: edit!.issRetido, irrfPerc: edit!.irrfPerc, tipoRetencao: edit!.tipoRetencao }) : null; } catch (err) { return setErro((err as Error).message); }
    setBusy(true);
    try {
      const base = { nome: edit!.nome.trim(), cpfCnpj: d, email: edit!.email.trim(), telefone: edit!.telefone.replace(/\D/g, ""), observacoes: edit!.observacoes.trim(), inscricaoMunicipal, endereco: endereco ?? null, retencoes, atualizadoEm: serverTimestamp() };
      if (edit!.id) await updateDoc(doc(db(), `escritorios/${escritorioId}/clientes/${edit!.id}`), base);
      else await addDoc(collection(db(), `escritorios/${escritorioId}/clientes`), { ...base, empresaIds: [], criadoEm: serverTimestamp(), criadoPor: user?.uid });
      setEdit(null);
    } catch (err: any) { setErro(err.message?.includes("permission") ? "Sem permissão ou dados inválidos." : err.message); } finally { setBusy(false); }
  }
  async function excluir(c: Cliente) { if (confirm(`Excluir ${c.nome}? As notas já emitidas não são afetadas.`)) await deleteDoc(doc(db(), `escritorios/${escritorioId}/clientes/${c.id}`)); }

  return (
    <>
      <Titulo titulo="Clientes" sub="Tomadores de serviço do escritório. Aparecem no autopreenchimento da emissão." acao={podeEmitir && <button className="btn-primary" onClick={() => { setErro(""); setEdit({ ...vazio }); }}><Plus size={16} /> Novo cliente</button>} />
      <div className="relative mb-4 max-w-md"><Search size={15} className="absolute left-3 top-2.5 text-ink-300" /><input className="input !pl-9" placeholder="Buscar por nome ou CPF/CNPJ" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="card overflow-x-auto">
        {carregando ? <Carregando /> : lista.length === 0 ? <Vazio titulo="Nenhum cliente" texto="Clientes são salvos automaticamente ao emitir, ou cadastre aqui." /> : (
          <table className="w-full"><thead><tr><th className="th">Nome</th><th className="th">CPF/CNPJ</th><th className="th">E-mail</th><th className="th" /></tr></thead>
            <tbody>{lista.map((c) => (
              <tr key={c.id} className="hover:bg-ink-50">
                <td className="td"><button className="font-semibold text-brand-800 hover:underline text-left" disabled={!podeEmitir} onClick={() => { setErro(""); setEdit({ nome: c.nome, cpfCnpj: c.cpfCnpj || "", email: c.email || "", telefone: c.telefone || "", observacoes: c.observacoes || "", inscricaoMunicipal: c.inscricaoMunicipal || "", endereco: { ...ENDERECO_VAZIO, ...(c.endereco || {}) }, issRetido: c.retencoes?.issRetido === true, irrfPerc: c.retencoes?.irrfPerc != null ? String(c.retencoes.irrfPerc) : "", tipoRetencao: c.retencoes?.tipoRetencao || "", id: c.id }); }}>{c.nome}</button></td>
                <td className="td tabular-nums">{mascaraCpfCnpj(c.cpfCnpj || "")}</td><td className="td">{c.email}</td>
                <td className="td text-right">{ehAdmin && <button aria-label="Excluir" className="p-1 text-rose-600" onClick={() => excluir(c)}><Trash2 size={15} /></button>}</td>
              </tr>))}</tbody></table>)}
      </div>
      <Modal aberto={!!edit} onFechar={() => setEdit(null)} titulo={edit?.id ? "Editar cliente" : "Novo cliente"} largura="max-w-2xl">
        {edit && <form onSubmit={salvar} className="space-y-4">
          <Campo rotulo="CPF / CNPJ" dica="Para CNPJ, digite o número: os dados da Receita são buscados sozinhos (ou clique na lupa).">
            <div className="flex gap-2"><input className="input" inputMode="numeric" value={mascaraCpfCnpj(edit.cpfCnpj)} onChange={(e) => { setEdit({ ...edit, cpfCnpj: e.target.value }); cnpjQ.aoDigitar(e.target.value); }} />
              <BotaoLupa carregando={cnpjQ.estado.carregando} desabilitado={edit.cpfCnpj.replace(/\D/g, "").length !== 14} onClick={() => cnpjQ.buscar(edit.cpfCnpj.replace(/\D/g, ""))} /></div></Campo>
          <CartaoCnpj estado={cnpjQ.estado} onUsar={usarDadosReceita} onDescartar={cnpjQ.limpar} />
          <Campo rotulo="Nome / razão social"><input className="input" required minLength={2} value={edit.nome} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></Campo>
          <div className="grid grid-cols-2 gap-3"><Campo rotulo="E-mail"><input className="input" type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Campo><Campo rotulo="Telefone"><input className="input" value={edit.telefone} onChange={(e) => setEdit({ ...edit, telefone: e.target.value })} /></Campo></div>
          <Campo rotulo="Inscrição municipal (CCM)" dica="Só para tomador estabelecido em São Paulo. Opcional."><input className="input" inputMode="numeric" maxLength={12} value={edit.inscricaoMunicipal} onChange={(e) => setEdit({ ...edit, inscricaoMunicipal: e.target.value.replace(/\D/g, "") })} /></Campo>
          <div><span className="label">Endereço</span><EnderecoCampos valor={edit.endereco as EnderecoTomador} onChange={(endereco) => setEdit({ ...edit, endereco })} onErro={setErro} /></div>
          {edit.cpfCnpj.replace(/\D/g, "").length === 14 && (
            <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-3 space-y-3">
              <div><p className="text-sm font-medium">Retenções padrão deste cliente (opcional)</p><p className="text-xs text-ink-500">Pré-preenchem a emissão quando este cliente é escolhido — você ainda pode mudar em cada nota. Ex.: hospital que retém ISS e IRRF.</p></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.issRetido} onChange={(e) => setEdit({ ...edit, issRetido: e.target.checked })} /> Este cliente retém o ISS</label>
              <Campo rotulo="IRRF retido (%)" dica="Em branco = usar o padrão da empresa. 0 = este cliente não retém."><input className="input sm:max-w-[8rem]" inputMode="decimal" value={edit.irrfPerc} onChange={(e) => setEdit({ ...edit, irrfPerc: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="ex.: 1,5" /></Campo>
              {empresas.some((x) => x.emissor === "paulistana") && (
                <Campo rotulo="Retenção de PIS/COFINS/CSLL (Nota Paulistana)"><select className="input" value={edit.tipoRetencao} onChange={(e) => setEdit({ ...edit, tipoRetencao: e.target.value })}><option value="">Usar o padrão da empresa</option>{Object.entries(TIPOS_RETENCAO).map(([k, x]) => <option key={k} value={k}>{x.rotulo}</option>)}</select></Campo>
              )}
            </div>
          )}
          <Campo rotulo="Observações"><textarea className="input" rows={2} value={edit.observacoes} onChange={(e) => setEdit({ ...edit, observacoes: e.target.value })} /></Campo>
          {erro && <Alerta tom="erro">{erro}</Alerta>}
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancelar</button><button className="btn-primary" disabled={busy}>Salvar</button></div>
        </form>}
      </Modal>
    </>
  );
}
