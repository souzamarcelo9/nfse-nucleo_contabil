import "server-only";
import { ApiError } from "./http";
import { apenasDigitos, textoLivre, validarCnpj } from "@/lib/nfse/util";
import { MUNICIPIOS } from "@/lib/nfse/municipios";
import { REGIMES } from "@/lib/nfse/regimes";
import { normalizarAliquotaIss } from "@/lib/nfse/regimes/nao-optante";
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
    if (!MUNICIPIOS[ibge]) throw new ApiError(400, "Município ainda não atendido. Por enquanto: São Paulo/SP.");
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
  if (tem("pTotTribSN")) {
    const v = Number(String(d.pTotTribSN).replace(",", "."));
    if (!(v >= 0 && v < 100)) throw new ApiError(400, "O percentual aproximado de tributos deve estar entre 0 e 99,99.");
    out.pTotTribSN = Math.round(v * 100) / 100;
  } else if (!parcial) out.pTotTribSN = 6;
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
  return out;
}
