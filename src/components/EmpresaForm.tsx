"use client";
import { useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { Alerta, Campo } from "@/components/ui";
import { mascaraCep, mascaraCpfCnpj } from "@/lib/formatos";
import { SERVICOS, formatarCodigoServico } from "@/lib/nfse/servicos";
import { AMBIENTES, type Empresa } from "@/lib/nfse/types";

type Dados = Partial<Empresa> & { endereco?: NonNullable<Empresa["endereco"]> };

export default function EmpresaForm({ eid, inicial, onSalvo }: { eid: string; inicial?: Empresa; onSalvo: (empresaId: string) => void }) {
  const edicao = !!inicial;
  const [proxN, setProxN] = useState("");
  const [d, setD] = useState<Dados>(inicial || { codigoMunicipio: "3550308", regime: "simples_me_epp", regApTribSN: 1, pTotTribSN: 6, ambiente: "homologacao", cTribNacPadrao: "040101", cTribMunPadrao: "001", endereco: {} });
  const [erro, setErro] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false); const [buscando, setBuscando] = useState(false);
  const set = (k: keyof Empresa, v: any) => setD((x) => ({ ...x, [k]: v }));
  const setEnd = (k: string, v: string) => setD((x) => ({ ...x, endereco: { ...(x.endereco || {}), [k]: v } }));

  async function buscarCnpj() {
    setErro(""); setBuscando(true);
    try {
      const r = await api(`/api/consulta/cnpj?cnpj=${(d.cnpj || "").replace(/\D/g, "")}`);
      setD((x) => ({ ...x, razaoSocial: r.razaoSocial || x.razaoSocial, nomeFantasia: r.nomeFantasia || x.nomeFantasia, email: r.email || x.email, telefone: r.telefone || x.telefone, endereco: { ...(x.endereco || {}), ...r.endereco } }));
    } catch (e: any) { setErro(e.message); } finally { setBuscando(false); }
  }
  async function buscarCep() {
    try { const r = await api(`/api/consulta/cep?cep=${(d.endereco?.cep || "").replace(/\D/g, "")}`); setD((x) => ({ ...x, endereco: { ...(x.endereco || {}), ...r } })); } catch (e: any) { setErro(e.message); }
  }
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setOk(""); setBusy(true);
    try {
      const corpo: any = { ...d }; delete corpo.id; delete corpo.certificado; delete corpo.nfseEnviaIM; delete corpo.nfseAssinatura; if (edicao && proxN) corpo.proximoNDps = proxN;
      if (edicao) { delete corpo.cnpj; await api(`/api/e/${eid}/empresas/${inicial!.id}`, { metodo: "PATCH", corpo }); setOk("Alterações salvas."); onSalvo(inicial!.id); }
      else { const r = await api(`/api/e/${eid}/empresas`, { corpo }); onSalvo(r.empresaId); }
    } catch (err: any) { setErro(err.message); } finally { setBusy(false); }
  }
  const servPadrao = SERVICOS.find((s) => s.c === d.cTribNacPadrao);

  return (
    <form onSubmit={salvar} className="space-y-6">
      <section className="card p-5 space-y-4">
        <h2 className="font-semibold text-brand-900">Dados da empresa</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <Campo rotulo="CNPJ" className="sm:col-span-1">
            <div className="flex gap-2">
              <input className="input" required disabled={edicao} value={mascaraCpfCnpj(d.cnpj || "")} onChange={(e) => set("cnpj", e.target.value.replace(/\D/g, ""))} inputMode="numeric" />
              {!edicao && <button type="button" className="btn-secondary !px-3" onClick={buscarCnpj} disabled={buscando} title="Preencher pelo CNPJ"><Search size={15} /></button>}
            </div>
          </Campo>
          <Campo rotulo="Razão social" className="sm:col-span-2"><input className="input" required value={d.razaoSocial || ""} onChange={(e) => set("razaoSocial", e.target.value)} /></Campo>
          <Campo rotulo="Nome fantasia"><input className="input" value={d.nomeFantasia || ""} onChange={(e) => set("nomeFantasia", e.target.value)} /></Campo>
          <Campo rotulo="Inscrição municipal (CCM)" dica="Só números. Se o município não exigir, deixe em branco."><input className="input" inputMode="numeric" value={d.inscricaoMunicipal || ""} onChange={(e) => set("inscricaoMunicipal", e.target.value.replace(/\D/g, ""))} /></Campo>
          <Campo rotulo="E-mail"><input className="input" type="email" value={d.email || ""} onChange={(e) => set("email", e.target.value)} /></Campo>
        </div>
        <div className="grid sm:grid-cols-6 gap-4">
          <Campo rotulo="CEP" className="sm:col-span-1"><input className="input" value={mascaraCep(d.endereco?.cep || "")} onBlur={buscarCep} onChange={(e) => setEnd("cep", e.target.value)} /></Campo>
          <Campo rotulo="Logradouro" className="sm:col-span-3"><input className="input" value={d.endereco?.logradouro || ""} onChange={(e) => setEnd("logradouro", e.target.value)} /></Campo>
          <Campo rotulo="Número"><input className="input" value={d.endereco?.numero || ""} onChange={(e) => setEnd("numero", e.target.value)} /></Campo>
          <Campo rotulo="Compl."><input className="input" value={d.endereco?.complemento || ""} onChange={(e) => setEnd("complemento", e.target.value)} /></Campo>
          <Campo rotulo="Bairro" className="sm:col-span-2"><input className="input" value={d.endereco?.bairro || ""} onChange={(e) => setEnd("bairro", e.target.value)} /></Campo>
          <Campo rotulo="Município" className="sm:col-span-3"><input className="input" value={d.endereco?.municipio || ""} onChange={(e) => setEnd("municipio", e.target.value)} /></Campo>
          <Campo rotulo="UF"><input className="input" maxLength={2} value={d.endereco?.uf || ""} onChange={(e) => setEnd("uf", e.target.value.toUpperCase())} /></Campo>
        </div>
      </section>

      <section className="card p-5 space-y-4">
        <h2 className="font-semibold text-brand-900">Configuração fiscal</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <Campo rotulo="Município emissor"><select className="input" value={d.codigoMunicipio} onChange={(e) => set("codigoMunicipio", e.target.value)}><option value="3550308">São Paulo/SP</option></select></Campo>
          <Campo rotulo="Regime tributário"><select className="input" value={d.regime} onChange={(e) => set("regime", e.target.value)}><option value="simples_me_epp">Simples Nacional — ME/EPP</option><option value="nao_optante">Lucro Presumido / Lucro Real</option></select></Campo>
          {d.regime === "simples_me_epp" ? (<>
          <Campo rotulo="Apuração do Simples (regApTribSN)"><select className="input" value={d.regApTribSN} onChange={(e) => set("regApTribSN", Number(e.target.value))}><option value={1}>1 — Tributos federais e municipal pelo SN</option><option value={2}>2 — ISSQN fora do SN</option><option value={3}>3 — Tributos fora do SN</option></select></Campo>
          <Campo rotulo="Alíquota efetiva aproximada (%)" dica="Informativo (Lei 12.741). Confirme com a contabilidade."><input className="input" inputMode="decimal" value={String(d.pTotTribSN ?? "")} onChange={(e) => set("pTotTribSN", e.target.value.replace(",", "."))} /></Campo>
          </>) : (
            <Campo rotulo="Alíquota do ISS (%) — opcional" dica="Deixe em branco: em São Paulo a Sefin aplica a alíquota do município. Só preencha se der o erro E0619."><input className="input" inputMode="decimal" value={String(d.aliquotaIss || "")} onChange={(e) => set("aliquotaIss", e.target.value.replace(",", "."))} /></Campo>
          )}
          <Campo rotulo="Serviço padrão" dica={servPadrao ? `${formatarCodigoServico(servPadrao.c)} — ${servPadrao.d.slice(0, 70)}` : "Código nacional de 6 dígitos"}><input className="input" inputMode="numeric" maxLength={6} value={d.cTribNacPadrao || ""} onChange={(e) => set("cTribNacPadrao", e.target.value.replace(/\D/g, ""))} /></Campo>
          <Campo rotulo="Código complementar municipal padrão" dica="São Paulo exige. 001 = genérico (tomador pessoa jurídica)."><input className="input" inputMode="numeric" maxLength={3} value={d.cTribMunPadrao || ""} onChange={(e) => set("cTribMunPadrao", e.target.value.replace(/\D/g, ""))} /></Campo>
        </div>
        <Campo rotulo="Ambiente de emissão">
          <select className="input sm:max-w-md" value={d.ambiente} onChange={(e) => set("ambiente", e.target.value)}>
            {Object.entries(AMBIENTES).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
          </select>
        </Campo>
        <div className="grid sm:grid-cols-3 gap-4">
          <Campo rotulo="Série da DPS" dica="Cada série tem numeração própria. Padrão do portal: 10. Não use 1 (Doctor Jads) nem 900 (portal do governo)."><input className="input" inputMode="numeric" maxLength={5} placeholder="10" value={d.serieDps || ""} onChange={(e) => set("serieDps", e.target.value.replace(/\D/g, ""))} /></Campo>
          {edicao && <Campo rotulo="Próximo número da DPS (opcional)" dica="Só avança. Em branco = não alterar. Vale para o ambiente e a série acima."><input className="input" inputMode="numeric" value={proxN} onChange={(e) => setProxN(e.target.value.replace(/\D/g, ""))} /></Campo>}
        </div>
        {d.ambiente === "producao" && <Alerta tom="aviso">Em produção as notas têm validade fiscal e geram obrigações. Teste antes em produção restrita.</Alerta>}
      </section>

      {erro && <Alerta tom="erro">{erro}</Alerta>}
      {ok && <Alerta tom="ok">{ok}</Alerta>}
      <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy ? "Salvando…" : edicao ? "Salvar alterações" : "Cadastrar empresa"}</button></div>
    </form>
  );
}
