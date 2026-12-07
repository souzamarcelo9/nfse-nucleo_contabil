/** Consulta de CNPJ em APIs públicas gratuitas (BrasilAPI → OpenCNPJ). Módulo puro, sem dependências. */
import { apenasDigitos, validarCnpj } from "./util";

export type DadosCnpj = {
  cnpj: string; razaoSocial: string; nomeFantasia: string; email: string; telefone: string; situacao: string; fonte: "brasilapi" | "opencnpj";
  endereco: { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; municipio: string; uf: string; codigoMunicipio: string };
};

const s = (v: unknown) => (v == null ? "" : String(v).trim());
const juntar = (...p: unknown[]) => p.map(s).filter(Boolean).join(" ");

export function normalizarBrasilApi(cnpj: string, d: any): DadosCnpj {
  return {
    cnpj, fonte: "brasilapi", razaoSocial: s(d.razao_social), nomeFantasia: s(d.nome_fantasia), email: s(d.email), telefone: apenasDigitos(s(d.ddd_telefone_1)),
    situacao: s(d.descricao_situacao_cadastral),
    endereco: { cep: apenasDigitos(s(d.cep)), logradouro: juntar(d.descricao_tipo_de_logradouro, d.logradouro), numero: s(d.numero), complemento: s(d.complemento), bairro: s(d.bairro), municipio: s(d.municipio), uf: s(d.uf), codigoMunicipio: d.codigo_municipio_ibge ? s(d.codigo_municipio_ibge) : "" },
  };
}

/** OpenCNPJ: campos do estabelecimento ficam aninhados em `estabelecimento` (tolera também o formato plano). */
export function normalizarOpenCnpj(cnpj: string, d: any): DadosCnpj {
  const e = d?.estabelecimento || d || {};
  const sit = s(e.situacao_cadastral);
  return {
    cnpj, fonte: "opencnpj", razaoSocial: s(d?.razao_social || e.razao_social), nomeFantasia: s(e.nome_fantasia), email: s(e.email),
    telefone: apenasDigitos(s(e.ddd1) + s(e.telefone1)),
    situacao: sit,
    endereco: {
      cep: apenasDigitos(s(e.cep)), logradouro: juntar(e.tipo_logradouro, e.logradouro), numero: s(e.numero), complemento: s(e.complemento), bairro: s(e.bairro),
      municipio: s(e.cidade?.nome || e.municipio), uf: s(e.estado?.sigla || e.uf), codigoMunicipio: s(e.cidade?.ibge_id || ""),
    },
  };
}

/** True quando a situação cadastral informada não é "ativa" (texto da BrasilAPI ou código/descrição do OpenCNPJ). */
export function situacaoInativa(situacao: string): boolean {
  const t = situacao.trim().toLowerCase();
  if (!t) return false;
  return !(t === "ativa" || t === "02" || t === "2");
}

type Fetcher = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export class CnpjNaoEncontrado extends Error {}
export class CnpjIndisponivel extends Error {}

/** Tenta a BrasilAPI e, se falhar (rede, 5xx, 429), o OpenCNPJ. 404 em ambas = não encontrado. */
export async function consultarCnpj(cnpjEntrada: string, f: Fetcher = fetch as any, timeoutMs = 8000): Promise<DadosCnpj> {
  const cnpj = apenasDigitos(cnpjEntrada);
  if (!validarCnpj(cnpj)) throw new Error("CNPJ inválido.");
  const fontes: { url: string; norm: (c: string, d: any) => DadosCnpj }[] = [
    { url: `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, norm: normalizarBrasilApi },
    { url: `https://api.opencnpj.com.br/${cnpj}`, norm: normalizarOpenCnpj },
  ];
  let todas404 = true;
  for (const fonte of fontes) {
    try {
      const r = await f(fonte.url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
      if (r.status === 404) continue;
      todas404 = false;
      if (!r.ok) continue;
      const dados = fonte.norm(cnpj, await r.json());
      if (dados.razaoSocial) return dados;
    } catch { todas404 = false; }
  }
  if (todas404) throw new CnpjNaoEncontrado("CNPJ não encontrado.");
  throw new CnpjIndisponivel("Consulta de CNPJ indisponível no momento. Preencha manualmente.");
}
