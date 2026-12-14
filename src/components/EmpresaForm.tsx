"use client";
import { useState } from "react";
import { BotaoLupa, CartaoCnpj, useConsultaCnpj, type DadosReceita } from "@/components/ConsultaCnpj";
import { api } from "@/lib/api";
import { Alerta, Campo } from "@/components/ui";
import { mascaraCep, mascaraCpfCnpj } from "@/lib/formatos";
import { SERVICOS, formatarCodigoServico } from "@/lib/nfse/servicos";
import { AMBIENTES, type ConfigPaulistana, type Empresa } from "@/lib/nfse/types";
import { TIPOS_RETENCAO } from "@/lib/nfse/providers/paulistana/retencao";
import { IBSCBS_IMOBILIARIA, IBSCBS_VAZIO } from "@/lib/nfse/imovel";

type Dados = Partial<Empresa> & { endereco?: NonNullable<Empresa["endereco"]> };

export default function EmpresaForm({ eid, inicial, onSalvo }: { eid: string; inicial?: Empresa; onSalvo: (empresaId: string) => void }) {
  const edicao = !!inicial;
  const [proxN, setProxN] = useState("");
  const [outroMun, setOutroMun] = useState(() => !!inicial?.codigoMunicipio && !["3550308", "5107909"].includes(inicial.codigoMunicipio));
  const [d, setD] = useState<Dados>(inicial || { codigoMunicipio: "3550308", regime: "simples_me_epp", regApTribSN: 1, pTotTribSN: 6, ambiente: "homologacao", cTribNacPadrao: "040101", cTribMunPadrao: "", endereco: {} });
  const [erro, setErro] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false); const [buscando, setBuscando] = useState(false);
  const set = (k: keyof Empresa, v: any) => setD((x) => ({ ...x, [k]: v }));
  const pau = d.emissor === "paulistana";
  const cfgPau: ConfigPaulistana = d.paulistana || { codigoServico: "", aliquota: 2, nbs: "", cClassTrib: "", cIndOp: "", retencaoPJ: "0" };
  const setPau = (k: keyof ConfigPaulistana, v: any) => setD((x) => ({ ...x, paulistana: { ...cfgPau, ...(x.paulistana || {}), [k]: v } }));
  const setEnd = (k: string, v: string) => setD((x) => ({ ...x, endereco: { ...(x.endereco || {}), [k]: v } }));

  const cnpjQ = useConsultaCnpj();
  const usarDadosReceita = (r: DadosReceita) => { setD((x) => ({ ...x, razaoSocial: r.razaoSocial || x.razaoSocial, nomeFantasia: r.nomeFantasia || x.nomeFantasia, email: r.email || x.email, telefone: r.telefone || x.telefone, endereco: { ...(x.endereco || {}), ...r.endereco } })); cnpjQ.limpar(); };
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
              <input className="input" required disabled={edicao} value={mascaraCpfCnpj(d.cnpj || "")} onChange={(e) => { set("cnpj", e.target.value.replace(/\D/g, "")); if (!edicao) cnpjQ.aoDigitar(e.target.value); }} inputMode="numeric" />
              {!edicao && <BotaoLupa carregando={cnpjQ.estado.carregando} desabilitado={(d.cnpj || "").replace(/\D/g, "").length !== 14} onClick={() => cnpjQ.buscar((d.cnpj || "").replace(/\D/g, ""))} />}
            </div>
          </Campo>
          {!edicao && (cnpjQ.estado.carregando || cnpjQ.estado.dados || cnpjQ.estado.erro) && <div className="sm:col-span-3"><CartaoCnpj estado={cnpjQ.estado} onUsar={usarDadosReceita} onDescartar={cnpjQ.limpar} /></div>}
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
          <Campo rotulo="Município emissor" dica={outroMun ? "Código IBGE de 7 dígitos do município do prestador (ex.: Sinop/MT = 5107909). O município precisa aderir ao padrão nacional da NFS-e." : undefined}>
            <select className="input" value={outroMun ? "outro" : d.codigoMunicipio} onChange={(e) => { if (e.target.value === "outro") { setOutroMun(true); set("codigoMunicipio", ""); } else { setOutroMun(false); set("codigoMunicipio", e.target.value); } }}>
              <option value="3550308">São Paulo/SP</option><option value="5107909">Sinop/MT</option><option value="outro">Outro município (informar código IBGE)…</option>
            </select>
            {outroMun && <input className="input mt-2" inputMode="numeric" maxLength={7} placeholder="Código IBGE (7 dígitos)" value={d.codigoMunicipio || ""} onChange={(e) => set("codigoMunicipio", e.target.value.replace(/\D/g, ""))} />}
          </Campo>
          <Campo rotulo="Regime tributário"><select className="input" value={d.regime} onChange={(e) => setD((x) => ({ ...x, regime: e.target.value as any, ...(e.target.value === "simples_me_epp" ? { emissor: "nacional" as const } : {}) }))}><option value="simples_me_epp">Simples Nacional — ME/EPP</option><option value="nao_optante">Lucro Presumido / Lucro Real</option></select></Campo>
          {d.regime === "nao_optante" && (
            <Campo rotulo="Emissor da NFS-e" dica="Em São Paulo, Lucro Presumido/Real segue na Nota Paulistana. Use o Emissor Nacional só se a empresa já emite por ele.">
              <select className="input" value={d.emissor || "nacional"} onChange={(e) => set("emissor", e.target.value)}><option value="nacional">Emissor Nacional (nfse.gov.br)</option><option value="paulistana">Nota Paulistana (Prefeitura de SP)</option></select>
            </Campo>
          )}
          {d.regime === "simples_me_epp" ? (<>
          <Campo rotulo="Apuração do Simples (regApTribSN)"><select className="input" value={d.regApTribSN} onChange={(e) => set("regApTribSN", Number(e.target.value))}><option value={1}>1 — Tributos federais e municipal pelo SN</option><option value={2}>2 — ISSQN fora do SN</option><option value={3}>3 — Tributos fora do SN</option></select></Campo>
          <Campo rotulo="Alíquota efetiva aproximada (%)" dica="Informativo (Lei 12.741). Confirme com a contabilidade."><input className="input" inputMode="decimal" value={String(d.pTotTribSN ?? "")} onChange={(e) => set("pTotTribSN", e.target.value.replace(",", "."))} /></Campo>
          </>) : pau ? null : (
            <Campo rotulo="Alíquota do ISS (%) — opcional" dica="Deixe em branco: em São Paulo a Sefin aplica a alíquota do município. Só preencha se der o erro E0619."><input className="input" inputMode="decimal" value={String(d.aliquotaIss || "")} onChange={(e) => set("aliquotaIss", e.target.value.replace(",", "."))} /></Campo>
          )}
          {d.regime === "nao_optante" && (<>
            {([["pTotTribFed", "Tributos federais aprox. (%)"], ["pTotTribEst", "Tributos estaduais aprox. (%)"], ["pTotTribMun", "Tributos municipais aprox. (%)"]] as const).map(([k, r]) => (
              <Campo key={k} rotulo={r} dica="Informativo (Lei 12.741) exigido na nota do não optante. Peça os percentuais à contabilidade; 0 é aceito."><input className="input" inputMode="decimal" value={String((d as any)[k] ?? "")} onChange={(e) => set(k as any, e.target.value.replace(",", "."))} placeholder="0" /></Campo>
            ))}
          </>)}
          {!pau && d.regime === "nao_optante" && (<>
            <Campo rotulo="PIS (%) informado na nota" dica="Padrão do Lucro Presumido: 0,65. Lucro Real (não cumulativo): confirme com a contabilidade."><input className="input" inputMode="decimal" value={String(d.pAliqPis ?? "0.65")} onChange={(e) => set("pAliqPis", e.target.value.replace(",", "."))} /></Campo>
            <Campo rotulo="COFINS (%) informada na nota" dica="Padrão do Lucro Presumido: 3,00."><input className="input" inputMode="decimal" value={String(d.pAliqCofins ?? "3")} onChange={(e) => set("pAliqCofins", e.target.value.replace(",", "."))} /></Campo>
          </>)}
          {!pau && d.regime === "nao_optante" && (
            <div className="sm:col-span-3 rounded-lg border border-brand-100 bg-brand-50/40 p-4 space-y-3">
              <Campo rotulo="NBS do serviço (9 dígitos, opcional)" dica="Informado em todas as notas, como o portal nacional. Ex.: corretagem de imóveis residenciais = 110012100."><input className="input sm:max-w-xs" inputMode="numeric" maxLength={9} value={String(d.ibscbs?.nbs ?? "")} onChange={(e) => setD((x) => ({ ...x, ibscbs: { ...(x.ibscbs || IBSCBS_VAZIO), nbs: e.target.value.replace(/\D/g, "") } }))} /></Campo>
              <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!d.ibscbs?.ativo} onChange={(e) => setD((x) => ({ ...x, ibscbs: { ...(x.ibscbs || IBSCBS_VAZIO), ativo: e.target.checked } }))} /> Informar IBS/CBS nas notas (como o portal nacional)</label>
              {d.ibscbs?.ativo && (<>
                <div className="grid sm:grid-cols-4 gap-3">
                  {([["cst", "CST IBS/CBS (3)", 3], ["cClassTrib", "cClassTrib (6)", 6], ["cIndOp", "Indicador da operação (6)", 6], ["tpOper", "Tipo de operação (1–5)", 1]] as const).map(([k, r, n]) => (
                    <Campo key={k} rotulo={r}><input className="input" inputMode="numeric" maxLength={n} value={String((d.ibscbs as any)?.[k] ?? "")} onChange={(e) => setD((x) => ({ ...x, ibscbs: { ...(x.ibscbs || IBSCBS_VAZIO), [k]: e.target.value.replace(/\D/g, "") } }))} /></Campo>
                  ))}
                </div>
                <button type="button" className="btn-ghost text-sm" onClick={() => setD((x) => ({ ...x, ibscbs: { ...IBSCBS_IMOBILIARIA } }))}>Preencher para imobiliária/corretagem (10.05.01)</button>
                <p className="text-xs text-ink-500">Valores do exemplo de nota do portal: CST 200, cClassTrib 200046, indicador 020301, tipo 1. Com indicador de imóvel é preciso informar o CIB ou o endereço do imóvel; na emissão há a opção "emitir sem IBS/CBS" para terrenos/lotes sem CIB. Confirme com a contabilidade.</p>
              </>)}
            </div>
          )}
          {!pau && d.regime === "nao_optante" && (
            <Campo rotulo="IRRF retido padrão (%) — tomador PJ" dica="Ex.: 1,5 (corretagem/comissões). Em branco ou 0 = sem retenção. Pode ser alterado a cada emissão. Confirme com o contador."><input className="input" inputMode="decimal" value={String(d.irrfPJ ?? "")} onChange={(e) => set("irrfPJ", e.target.value.replace(",", "."))} /></Campo>
          )}
          {!pau && (<>
          <Campo rotulo="Serviço padrão" dica={servPadrao ? `${formatarCodigoServico(servPadrao.c)} — ${servPadrao.d.slice(0, 70)}` : "Código nacional de 6 dígitos"}><input className="input" inputMode="numeric" maxLength={6} value={d.cTribNacPadrao || ""} onChange={(e) => set("cTribNacPadrao", e.target.value.replace(/\D/g, ""))} /></Campo>
          <Campo rotulo="Código complementar municipal padrão (opcional)" dica="Opcional. Deixe em branco se não souber: na emissão o sistema lista os códigos do município e lembra o último aceito."><input className="input" inputMode="numeric" maxLength={3} value={d.cTribMunPadrao || ""} onChange={(e) => set("cTribMunPadrao", e.target.value.replace(/\D/g, ""))} /></Campo>
          </>)}
        </div>
        {pau && (
          <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-4 space-y-4">
            <p className="text-sm font-semibold text-brand-900">Nota Paulistana — padrões da empresa</p>
            <p className="text-xs text-ink-500">Ficam pré-preenchidos na emissão e podem ser ajustados nota a nota. Confirme os códigos com o contador da empresa.</p>
            <div className="grid sm:grid-cols-3 gap-4">
              <Campo rotulo="Código do serviço (Prefeitura)" dica="5 dígitos. Ex.: 04030 = Medicina e biomedicina; 02880 = Contabilidade e auditoria."><input className="input" inputMode="numeric" maxLength={5} value={cfgPau.codigoServico} onChange={(e) => setPau("codigoServico", e.target.value.replace(/\D/g, ""))} /></Campo>
              <Campo rotulo="Alíquota do ISS (%)" dica="Entre 2% e 5% conforme o serviço."><input className="input" inputMode="decimal" value={String(cfgPau.aliquota ?? "")} onChange={(e) => setPau("aliquota", e.target.value.replace(",", "."))} /></Campo>
              <Campo rotulo="Retenção PIS/COFINS/CSLL padrão (tomador PJ)" dica="Vale quando o tomador é pessoa jurídica. Para pessoa física é sempre 0."><select className="input" value={cfgPau.retencaoPJ} onChange={(e) => setPau("retencaoPJ", e.target.value)}>{Object.entries(TIPOS_RETENCAO).map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}</select></Campo>
              <Campo rotulo="IRRF retido padrão (%) — tomador PJ" dica="Ex.: 1,5. Deixe em branco/0 se o tomador não retém IRRF. Confirme com o contador."><input className="input" inputMode="decimal" value={String(cfgPau.irrfPJ ?? "")} onChange={(e) => setPau("irrfPJ", e.target.value.replace(",", "."))} /></Campo>
              <Campo rotulo="NBS (9 dígitos)" dica="Ex.: 123012100 (clínica médica). Reforma Tributária."><input className="input" inputMode="numeric" maxLength={9} value={cfgPau.nbs} onChange={(e) => setPau("nbs", e.target.value.replace(/\D/g, ""))} /></Campo>
              <Campo rotulo="cClassTrib (6 dígitos)" dica="Classificação tributária IBS/CBS. Ex.: 200029 = saúde humana."><input className="input" inputMode="numeric" maxLength={6} value={cfgPau.cClassTrib} onChange={(e) => setPau("cClassTrib", e.target.value.replace(/\D/g, ""))} /></Campo>
              <Campo rotulo="cIndOp (6 dígitos)" dica="Indicador de operação. Ex.: 030101 = serviço presencial a pessoa física."><input className="input" inputMode="numeric" maxLength={6} value={cfgPau.cIndOp} onChange={(e) => setPau("cIndOp", e.target.value.replace(/\D/g, ""))} /></Campo>
            </div>
            <Alerta tom="info">Nesta Prefeitura, "produção restrita" usa o método de teste: o pedido é validado, mas nenhuma NFS-e é gerada.</Alerta>
          </div>
        )}
        <Campo rotulo="Ambiente de emissão">
          <select className="input sm:max-w-md" value={d.ambiente} onChange={(e) => set("ambiente", e.target.value)}>
            {Object.entries(AMBIENTES).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
          </select>
        </Campo>
        {!pau && (
        <div className="grid sm:grid-cols-3 gap-4">
          <Campo rotulo="Série da DPS" dica="Cada série tem numeração própria. Padrão do portal: 10. Não use 1 (Doctor Jads) nem 900 (portal do governo)."><input className="input" inputMode="numeric" maxLength={5} placeholder="10" value={d.serieDps || ""} onChange={(e) => set("serieDps", e.target.value.replace(/\D/g, ""))} /></Campo>
          {edicao && <Campo rotulo="Próximo número da DPS (opcional)" dica="Só avança. Em branco = não alterar. Vale para o ambiente e a série acima."><input className="input" inputMode="numeric" value={proxN} onChange={(e) => setProxN(e.target.value.replace(/\D/g, ""))} /></Campo>}
        </div>
        )}
        {d.ambiente === "producao" && <Alerta tom="aviso">Em produção as notas têm validade fiscal e geram obrigações. Teste antes em produção restrita.</Alerta>}
      </section>

      {erro && <Alerta tom="erro">{erro}</Alerta>}
      {ok && <Alerta tom="ok">{ok}</Alerta>}
      <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy ? "Salvando…" : edicao ? "Salvar alterações" : "Cadastrar empresa"}</button></div>
    </form>
  );
}
