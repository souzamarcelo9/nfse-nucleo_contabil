"use client";
import { use, useRef, useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import EmpresaForm from "@/components/EmpresaForm";
import ServicoPicker from "@/components/ServicoPicker";
import { Alerta, Campo, Carregando, Modal, Titulo } from "@/components/ui";
import { api } from "@/lib/api";
import { formatarData } from "@/lib/formatos";
import { formatarCodigoServico, servicoPorCodigo } from "@/lib/nfse/servicos";
import type { Empresa, ServicoFavorito } from "@/lib/nfse/types";

function Certificado({ eid, e }: { eid: string; e: Empresa }) {
  const input = useRef<HTMLInputElement>(null);
  const [senha, setSenha] = useState(""); const [arq, setArq] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ tom: "ok" | "erro" | "aviso"; t: string } | null>(null); const [busy, setBusy] = useState(false);
  const c = e.certificado;
  async function enviar() {
    if (!arq) return; setBusy(true); setMsg(null);
    try {
      const buf = new Uint8Array(await arq.arrayBuffer()); let bin = ""; buf.forEach((b) => (bin += String.fromCharCode(b)));
      const r = await api(`/api/e/${eid}/empresas/${e.id}/certificado`, { corpo: { pfxBase64: btoa(bin), senha } });
      setMsg({ tom: r.aviso ? "aviso" : "ok", t: r.aviso || `Certificado de ${r.titular} importado (válido até ${new Date(r.validoAte).toLocaleDateString("pt-BR")}).` });
      setSenha(""); setArq(null); if (input.current) input.current.value = "";
    } catch (err: any) { setMsg({ tom: "erro", t: err.message }); } finally { setBusy(false); }
  }
  async function remover() {
    if (!confirm("Remover o certificado desta empresa? Ela não poderá emitir até importar outro.")) return;
    try { await api(`/api/e/${eid}/empresas/${e.id}/certificado`, { metodo: "DELETE" }); setMsg({ tom: "ok", t: "Certificado removido." }); } catch (err: any) { setMsg({ tom: "erro", t: err.message }); }
  }
  return (
    <section className="card p-5 space-y-4">
      <h2 className="font-semibold text-brand-900">Certificado digital A1</h2>
      {c?.status === "configurado" ? (
        <div className="text-sm space-y-1"><p><b>Titular:</b> {c.titular}</p><p><b>CNPJ:</b> {c.cnpj || "—"} · <b>Válido até:</b> {formatarData(c.validoAte)}</p>
          <button className="btn-ghost !text-rose-600 !px-0" onClick={remover}><Trash2 size={14} /> Remover certificado</button></div>
      ) : <Alerta tom="aviso">Nenhum certificado importado. Sem ele a empresa não emite.</Alerta>}
      <div className="grid sm:grid-cols-3 gap-3 items-end">
        <Campo rotulo="Arquivo .pfx / .p12"><input ref={input} type="file" accept=".pfx,.p12" className="input !p-1.5" onChange={(ev) => setArq(ev.target.files?.[0] || null)} /></Campo>
        <Campo rotulo="Senha do certificado"><input className="input" type="password" autoComplete="off" value={senha} onChange={(ev) => setSenha(ev.target.value)} /></Campo>
        <button className="btn-primary" disabled={busy || !arq || !senha} onClick={enviar}><Upload size={15} /> {busy ? "Importando…" : c?.status === "configurado" ? "Substituir" : "Importar"}</button>
      </div>
      <p className="text-[11px] text-ink-500">O arquivo e a senha são guardados no Google Secret Manager; o banco de dados só guarda titular, CNPJ e validade.</p>
      {msg && <Alerta tom={msg.tom}>{msg.t}</Alerta>}
    </section>
  );
}

function Favoritos({ eid, e }: { eid: string; e: Empresa }) {
  const [lista, setLista] = useState<ServicoFavorito[]>(e.servicosFavoritos || []);
  const [add, setAdd] = useState(false); const [msg, setMsg] = useState<{ tom: "ok" | "erro"; t: string } | null>(null);
  const alterar = (i: number, k: keyof ServicoFavorito, v: any) => setLista((l) => l.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  async function salvar() {
    try { await api(`/api/e/${eid}/empresas/${e.id}`, { metodo: "PATCH", corpo: { servicosFavoritos: lista } }); setMsg({ tom: "ok", t: "Favoritos salvos." }); } catch (err: any) { setMsg({ tom: "erro", t: err.message }); }
  }
  return (
    <section className="card p-5 space-y-4">
      <div className="flex items-center justify-between"><h2 className="font-semibold text-brand-900">Serviços favoritos</h2><button className="btn-secondary" onClick={() => setAdd(true)}><Plus size={15} /> Adicionar</button></div>
      <p className="text-sm text-ink-500">Atalhos de emissão: serviço + código complementar + texto padrão + valor sugerido.</p>
      {lista.length === 0 && <p className="text-sm text-ink-500">Nenhum favorito ainda.</p>}
      {lista.map((f, i) => (
        <div key={f.id} className="border border-black/10 rounded-lg p-3 space-y-3">
          <div className="flex items-center justify-between gap-3"><p className="text-sm"><span className="font-mono text-xs text-brand-800">{formatarCodigoServico(f.cTribNac)}</span> {servicoPorCodigo(f.cTribNac)?.d.slice(0, 90)}</p><button className="p-1 text-rose-600" aria-label="Remover" onClick={() => setLista((l) => l.filter((_, j) => j !== i))}><Trash2 size={15} /></button></div>
          <div className="grid sm:grid-cols-4 gap-3">
            <Campo rotulo="Apelido" className="sm:col-span-2"><input className="input" value={f.apelido} onChange={(ev) => alterar(i, "apelido", ev.target.value)} /></Campo>
            <Campo rotulo="Cód. complementar"><input className="input" maxLength={3} value={f.cTribMun || ""} onChange={(ev) => alterar(i, "cTribMun", ev.target.value.replace(/\D/g, ""))} /></Campo>
            <Campo rotulo="Valor sugerido"><input className="input" inputMode="decimal" value={f.valor ?? ""} onChange={(ev) => alterar(i, "valor", ev.target.value.replace(",", "."))} /></Campo>
          </div>
          <Campo rotulo="Discriminação padrão"><textarea className="input" rows={2} maxLength={1000} value={f.discriminacao || ""} onChange={(ev) => alterar(i, "discriminacao", ev.target.value)} /></Campo>
        </div>
      ))}
      {msg && <Alerta tom={msg.tom}>{msg.t}</Alerta>}
      <div className="flex justify-end"><button className="btn-primary" onClick={salvar}>Salvar favoritos</button></div>
      <Modal aberto={add} onFechar={() => setAdd(false)} titulo="Escolher serviço" largura="max-w-2xl">
        <ServicoPicker onEscolher={(s) => { setLista((l) => [...l, { id: `f${Date.now().toString(36)}`, apelido: s.d.slice(0, 60), cTribNac: s.c, cTribMun: e.cTribMunPadrao || "" }]); setAdd(false); }} />
      </Modal>
    </section>
  );
}

export default function EmpresaDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { empresas, escritorioId, ehAdmin } = useApp();
  const e = empresas.find((x) => x.id === id);
  if (!escritorioId) return <Carregando />;
  if (!e) return empresas.length ? <Alerta tom="aviso">Empresa não encontrada.</Alerta> : <Carregando />;
  if (!ehAdmin) return <Alerta tom="aviso">Só administradores editam empresas.</Alerta>;
  return (
    <div className="space-y-6">
      <Titulo titulo={e.razaoSocial} sub="Dados, configuração fiscal, certificado e favoritos." />
      <Certificado eid={escritorioId} e={e} />
      <EmpresaForm eid={escritorioId} inicial={e} onSalvo={() => {}} />
      <Favoritos key={(e.servicosFavoritos || []).length + e.id} eid={escritorioId} e={e} />
    </div>
  );
}
