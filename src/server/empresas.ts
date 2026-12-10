import "server-only";
import { ApiError } from "./http";
import { apenasDigitos, textoLivre, validarCnpj } from "@/lib/nfse/util";
import { ibgeValido } from "@/lib/nfse/municipios";
import { normalizarConfigIbsCbs } from "@/lib/nfse/imovel";
import { REGIMES } from "@/lib/nfse/regimes";
import { normalizarAliquotaIss } from "@/lib/nfse/regimes/nao-optante";
import { TIPOS_RETENCAO } from "@/lib/nfse/providers/paulistana/retencao";
import { servicoPorCodigo } from "@/lib/nfse/servicos";
import type { Empresa, RegimeId, ServicoFavorito } from "@/lib/nfse/types";

type Dados = Record<string, any>;

/** Valida e normaliza os campos editáveis de uma empresa (lista branca: o resto é ignorado). */
export function normalizarEmpresa(d: Dados, parcial = false): Partial<Empresa> {
  const out: Partial<Empresa> = {};
  const tem = (k: string) => d[k] !== undefined;

  if (!parcial || tem("cnpj")) {
    const cnpj = apenasDigitos(d.cnpj);
    if (!validarCnpj(cnpj)) throw new ApiError(400, "CNPJ inválido.");
    out.cnpj = cnpj;
  }
  if (!parcial || tem("razaoSocial")) {
    const r = textoLivre(d.razaoSocial, 150);
    if (r.length < 3) throw new ApiError(400, "Informe a razão social.");
    out.razaoSocial = r;
  }
  if (tem("nomeFantasia")) out.nomeFantasia = textoLivre(d.nomeFantasia, 150);
  if (tem("inscricaoMunicipal")) {
    const im = apenasDigitos(d.inscricaoMunicipal);
    if (im.length > 15) throw new ApiError(400, "Inscrição municipal inválida (máx. 15 dígitos).");
    out.inscricaoMunicipal = im;
  }
  if (tem("email")) {
    const e = String(d.email || "").trim().slice(0, 80);
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ApiError(400, "E-mail da empresa inválido.");
    out.email = e;
  }
  if (tem("telefone")) out.telefone = apenasDigitos(d.telefone).slice(0, 14);
  if (tem("endereco") && d.endereco && typeof d.endereco === "object") {
    const e = d.endereco;
    out.endereco = {
      cep: apenasDigitos(e.cep).slice(0, 8), logradouro: textoLivre(e.logradouro, 120), numero: textoLivre(e.numero, 10),
      complemento: textoLivre(e.complemento, 60), bairro: textoLivre(e.bairro, 60), municipio: textoLivre(e.municipio, 60),
      uf: String(e.uf || "").toUpperCase().slice(0, 2), codigoMunicipio: apenasDigitos(e.codigoMunicipio).slice(0, 7),
    };
  }
  if (!parcial || tem("codigoMunicipio")) {
    const ibge = apenasDigitos(d.codigoMunicipio || "3550308");
    if (!ibgeValido(ibge)) throw new ApiError(400, "Código IBGE do município emissor inválido (7 dígitos). Confira em ibge.gov.br ou na ficha do CNPJ.");
    out.codigoMunicipio = ibge;
  }
  if (!parcial || tem("regime")) {
    const r = (d.regime || "simples_me_epp") as RegimeId;
    if (!REGIMES[r]) throw new ApiError(400, "Regime tributário ainda não suportado.");
    out.regime = r;
  }
  if (tem("regApTribSN")) {
    const v = Number(d.regApTribSN);
    if (![1, 2, 3].includes(v)) throw new ApiError(400, "Regime de apuração do Simples inválido.");
    out.regApTribSN = v;
  } else if (!parcial) out.regApTribSN = 1;
  if (tem("ibscbs")) {
    try { out.ibscbs = normalizarConfigIbsCbs(d.ibscbs); } catch (e: any) { throw new ApiError(400, e.message); }
  }
  for (const k of ["pAliqPis", "pAliqCofins"] as const) {
    if (!tem(k)) continue;
    const v = d[k] == null || d[k] === "" ? (k === "pAliqPis" ? 0.65 : 3) : Number(String(d[k]).replace(",", "."));
    if (!Number.isFinite(v) || v < 0 || v > 20) throw new ApiError(400, "As alíquotas de PIS/COFINS devem ficar entre 0 e 20%.");
    out[k] = Math.round(v * 100) / 100;
  }
  for (const k of ["pTotTribFed", "pTotTribEst", "pTotTribMun"] as const) {
    if (!tem(k)) continue;
    const v = d[k] == null || d[k] === "" ? 0 : Number(String(d[k]).replace(",", "."));
    if (!Number.isFinite(v) || v < 0 || v >= 100) throw new ApiError(400, "Os percentuais aproximados de tributos devem ficar entre 0 e 99,99.");
    out[k] = Math.round(v * 100) / 100;
  }
  if (tem("pTotTribSN")) {
    const v = Number(String(d.pTotTribSN).replace(",", "."));
    if (!(v >= 0 && v < 100)) throw new ApiError(400, "O percentual aproximado de tributos deve estar entre 0 e 99,99.");
    out.pTotTribSN = Math.round(v * 100) / 100;
  } else if (!parcial) out.pTotTribSN = 6;
  if (tem("emissor")) {
    if (!["nacional", "paulistana"].includes(d.emissor)) throw new ApiError(400, "Emissor inválido.");
    out.emissor = d.emissor;
  }
  if (tem("paulistana") && d.paulistana && typeof d.paulistana === "object") {
    const x = d.paulistana, dig = (v: unknown, n: number, nome: string, vazioOk = true) => {
      const t = apenasDigitos(v); if (!t && vazioOk) return ""; if (t.length !== n) throw new ApiError(400, `${nome} deve ter ${n} dígitos.`); return t;
    };
    let aliquota = 0;
    try { aliquota = normalizarAliquotaIss(x.aliquota); } catch (e: any) { throw new ApiError(400, e.message); }
    const irrfPJ = x.irrfPJ == null || (x.irrfPJ as unknown) === "" ? 0 : Number(String(x.irrfPJ).replace(",", "."));
    if (!Number.isFinite(irrfPJ) || irrfPJ < 0 || irrfPJ > 15) throw new ApiError(400, "O percentual de IRRF deve estar entre 0 e 15%.");
    const ret = String(x.retencaoPJ ?? "0");
    if (!TIPOS_RETENCAO[ret]) throw new ApiError(400, "Tipo de retenção PIS/COFINS/CSLL inválido.");
    out.paulistana = {
      codigoServico: dig(x.codigoServico, 5, "O código do serviço da Prefeitura"), aliquota, nbs: dig(x.nbs, 9, "O NBS"),
      cClassTrib: dig(x.cClassTrib, 6, "O cClassTrib"), cIndOp: dig(x.cIndOp, 6, "O cIndOp"), retencaoPJ: ret, irrfPJ,
    };
  }
  if (tem("irrfPJ")) {
    const v = d.irrfPJ == null || d.irrfPJ === "" ? 0 : Number(String(d.irrfPJ).replace(",", "."));
    if (!Number.isFinite(v) || v < 0 || v > 15) throw new ApiError(400, "O percentual de IRRF deve estar entre 0 e 15%.");
    out.irrfPJ = Math.round(v * 100) / 100;
  }
  if (tem("aliquotaIss")) {
    try { out.aliquotaIss = normalizarAliquotaIss(d.aliquotaIss); } catch (e: any) { throw new ApiError(400, e.message); }
  }
  if (tem("ambiente")) {
    if (!["homologacao", "producao"].includes(d.ambiente)) throw new ApiError(400, "Ambiente inválido.");
    out.ambiente = d.ambiente;
  } else if (!parcial) out.ambiente = "homologacao";
  if (tem("serieDps")) {
    const v = apenasDigitos(d.serieDps);
    if (v && !(Number(v) >= 1 && Number(v) <= 49999)) throw new ApiError(400, "A série da DPS deve ficar entre 1 e 49999 (900 é a série do portal do governo).");
    out.serieDps = v ? String(Number(v)) : "";
  }
  if (tem("cTribNacPadrao")) {
    const c = apenasDigitos(d.cTribNacPadrao);
    if (c && !servicoPorCodigo(c)) throw new ApiError(400, "Serviço padrão não encontrado na lista nacional.");
    out.cTribNacPadrao = c;
  }
  if (tem("cTribMunPadrao")) {
    const c = apenasDigitos(d.cTribMunPadrao);
    if (c && c.length !== 3) throw new ApiError(400, "O código complementar municipal tem 3 dígitos.");
    out.cTribMunPadrao = c;
  }
  if (tem("servicosFavoritos") && Array.isArray(d.servicosFavoritos)) {
    out.servicosFavoritos = d.servicosFavoritos.slice(0, 30).map((f: Dados, i: number): ServicoFavorito => {
      const c = apenasDigitos(f.cTribNac);
      if (!servicoPorCodigo(c)) throw new ApiError(400, `Serviço favorito ${i + 1} não encontrado na lista nacional.`);
      const m = apenasDigitos(f.cTribMun);
      if (m && m.length !== 3) throw new ApiError(400, `Código complementar do favorito ${i + 1} inválido.`);
      const valor = f.valor === "" || f.valor == null ? undefined : Number(f.valor);
      return {
        id: String(f.id || `f${Date.now().toString(36)}${i}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24),
        apelido: textoLivre(f.apelido, 60) || servicoPorCodigo(c)!.d.slice(0, 60),
        cTribNac: c, cTribMun: m, discriminacao: textoLivre(f.discriminacao, 1000),
        ...(valor && valor > 0 ? { valor } : {}),
      };
    });
  }
  if (tem("ativo")) out.ativo = d.ativo !== false;
  if (out.emissor === "paulistana" && out.regime && out.regime !== "nao_optante") {
    throw new ApiError(400, "A Nota Paulistana atende só Lucro Presumido/Real. Empresa do Simples Nacional emite pelo Emissor Nacional.");
  }
  return out;
}
