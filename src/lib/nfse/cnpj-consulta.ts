/** Consulta de CNPJ em APIs públicas gratuitas (BrasilAPI → OpenCNPJ). Módulo puro, sem dependências. */
import { apenasDigitos, validarCnpj } from "./util";

export type DadosCnpj = {
  cnpj: string; razaoSocial: string; nomeFantasia: string; email: string; telefone: string; situacao: string; fonte: "brasilapi" | "minhareceita" | "opencnpj" | "cnpjws" | "receitaws";
  endereco: { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; municipio: string; uf: string; codigoMunicipio: string };
};

const s = (v: unknown) => (v == null ? "" : String(v).trim());
const juntar = (...p: unknown[]) => p.map(s).filter(Boolean).join(" ");

export function normalizarBrasilApi(cnpj: string, d: any, fonte: DadosCnpj["fonte"] = "brasilapi"): DadosCnpj {
  return {
    cnpj, fonte, razaoSocial: s(d.razao_social), nomeFantasia: s(d.nome_fantasia), email: s(d.email), telefone: apenasDigitos(s(d.ddd_telefone_1)),
    situacao: s(d.descricao_situacao_cadastral),
    endereco: { cep: apenasDigitos(s(d.cep)), logradouro: juntar(d.descricao_tipo_de_logradouro, d.logradouro), numero: s(d.numero), complemento: s(d.complemento), bairro: s(d.bairro), municipio: s(d.municipio), uf: s(d.uf), codigoMunicipio: d.codigo_municipio_ibge ? s(d.codigo_municipio_ibge) : "" },
  };
}

/** OpenCNPJ: campos do estabelecimento ficam aninhados em `estabelecimento` (tolera também o formato plano). */
export function normalizarOpenCnpj(cnpj: string, d: any, fonte: DadosCnpj["fonte"] = "opencnpj"): DadosCnpj {
  const e = d?.estabelecimento || d || {};
  const sit = s(e.situacao_cadastral);
  return {
    cnpj, fonte, razaoSocial: s(d?.razao_social || e.razao_social), nomeFantasia: s(e.nome_fantasia), email: s(e.email),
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

/** ReceitaWS: formato plano (nome, fantasia, logradouro, municipio, uf...). Não traz o código IBGE. */
export function normalizarReceitaWs(cnpj: string, d: any): DadosCnpj {
  return {
    cnpj, fonte: "receitaws", razaoSocial: s(d.nome), nomeFantasia: s(d.fantasia), email: s(d.email), telefone: apenasDigitos(s(d.telefone).split("/")[0]),
    situacao: s(d.situacao),
    endereco: { cep: apenasDigitos(s(d.cep)), logradouro: s(d.logradouro), numero: s(d.numero), complemento: s(d.complemento), bairro: s(d.bairro), municipio: s(d.municipio), uf: s(d.uf), codigoMunicipio: "" },
  };
}

type Fetcher = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export class CnpjNaoEncontrado extends Error {}
export class CnpjIndisponivel extends Error {}

interface Fonte { nome: string; url: (c: string) => string; norm: (c: string, d: any) => DadosCnpj }
const FONTES_PRINCIPAIS: Fonte[] = [
  { nome: "BrasilAPI", url: (c) => `https://brasilapi.com.br/api/cnpj/v1/${c}`, norm: (c, d) => normalizarBrasilApi(c, d) },
  { nome: "Minha Receita", url: (c) => `https://minhareceita.org/${c}`, norm: (c, d) => normalizarBrasilApi(c, d, "minhareceita") },
  { nome: "OpenCNPJ", url: (c) => `https://api.opencnpj.com.br/${c}`, norm: (c, d) => normalizarOpenCnpj(c, d) },
];
// Limite baixo no plano grátis (3 consultas/min): só entram se as principais falharem.
const FONTES_RESERVA: Fonte[] = [
  { nome: "CNPJ.ws", url: (c) => `https://publica.cnpj.ws/cnpj/${c}`, norm: (c, d) => normalizarOpenCnpj(c, d, "cnpjws") },
  { nome: "ReceitaWS", url: (c) => `https://receitaws.com.br/v1/cnpj/${c}`, norm: (c, d) => (d?.status === "ERROR" ? ({ razaoSocial: "" } as DadosCnpj) : normalizarReceitaWs(c, d)) },
];

type Tentativa = { nome: string; dados?: DadosCnpj; status: string; naoEncontrado?: boolean };

async function tentar(f: Fetcher, fonte: Fonte, cnpj: string, timeoutMs: number): Promise<Tentativa> {
  try {
    const r = await f(fonte.url(cnpj), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
    if (r.status === 404) return { nome: fonte.nome, status: "não encontrado", naoEncontrado: true };
    if (!r.ok) return { nome: fonte.nome, status: `HTTP ${r.status}` };
    const dados = fonte.norm(cnpj, await r.json());
    return dados.razaoSocial ? { nome: fonte.nome, dados, status: "ok" } : { nome: fonte.nome, status: "resposta sem dados" };
  } catch (e: any) {
    return { nome: fonte.nome, status: e?.name === "TimeoutError" || e?.name === "AbortError" ? "tempo esgotado" : "sem conexão" };
  }
}

/** Primeira resposta válida entre as fontes (consultadas em paralelo), ou null com o resultado de todas. */
async function primeiraValida(f: Fetcher, fontes: Fonte[], cnpj: string, timeoutMs: number): Promise<{ dados?: DadosCnpj; tentativas: Tentativa[] }> {
  const tentativas: Tentativa[] = [];
  return new Promise((resolve) => {
    let pendentes = fontes.length, resolvido = false;
    for (const fonte of fontes) {
      tentar(f, fonte, cnpj, timeoutMs).then((t) => {
        tentativas.push(t); pendentes--;
        if (!resolvido && t.dados) { resolvido = true; resolve({ dados: t.dados, tentativas }); }
        else if (pendentes === 0 && !resolvido) resolve({ tentativas });
      });
    }
  });
}

/** Completa o código IBGE do município pelo CEP (ViaCEP) quando a fonte não o traz. Falhas são ignoradas. */
async function completarIbge(d: DadosCnpj, f: Fetcher): Promise<DadosCnpj> {
  if (d.endereco.codigoMunicipio || d.endereco.cep.length !== 8) return d;
  try {
    const r = await f(`https://viacep.com.br/ws/${d.endereco.cep}/json/`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    const j = r.ok ? await r.json() : null;
    const ibge = apenasDigitos(s(j?.ibge));
    if (ibge.length === 7) return { ...d, endereco: { ...d.endereco, codigoMunicipio: ibge } };
  } catch { /* segue sem o código: o usuário pode preencher pelo CEP */ }
  return d;
}

/** Consulta em fontes públicas gratuitas: BrasilAPI, Minha Receita e OpenCNPJ em paralelo; CNPJ.ws e ReceitaWS de reserva.
 * Duas fontes dizendo 404 = não encontrado. Se tudo falhar, a mensagem informa o que cada fonte respondeu. */
export async function consultarCnpj(cnpjEntrada: string, f: Fetcher = fetch as any, timeoutMs = 7000): Promise<DadosCnpj> {
  const cnpj = apenasDigitos(cnpjEntrada);
  if (!validarCnpj(cnpj)) throw new Error("CNPJ inválido.");
  const a = await primeiraValida(f, FONTES_PRINCIPAIS, cnpj, timeoutMs);
  if (a.dados) return completarIbge(a.dados, f);
  const tent = [...a.tentativas];
  if (tent.filter((t) => t.naoEncontrado).length < 2) {
    for (const fonte of FONTES_RESERVA) {
      const t = await tentar(f, fonte, cnpj, timeoutMs);
      tent.push(t);
      if (t.dados) return completarIbge(t.dados, f);
    }
  }
  if (tent.filter((t) => t.naoEncontrado).length >= 2) throw new CnpjNaoEncontrado("CNPJ não encontrado na base da Receita. Confira os números (empresas abertas há poucos dias ainda podem não constar).");
  throw new CnpjIndisponivel(`Consulta de CNPJ indisponível agora. Preencha manualmente. (${tent.map((t) => `${t.nome}: ${t.status}`).join(" · ")})`);
}
