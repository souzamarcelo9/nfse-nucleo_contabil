/** Recuperação (a parte "R" do RAG): busca textual BM25 em português, com prioridade para códigos de erro (E0932…).
 * A base é pequena (dezenas de artigos), então não precisa de banco vetorial: roda em memória, sem custo e sem rede. */
import { ARTIGOS, type Artigo } from "./artigos";

const PARADAS = new Set("a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sobre e ou mas que se ao aos à às é foi ser são sao esta está estao estão tem tenho ter como qual quais quando onde meu minha meus minhas me eu nao não isso isto esse essa esses essas ja já mais muito pra pro pelo pela aqui ali la lá fazer faco faço posso pode podemos preciso sistema nota".split(" "));

export const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export function tokenizar(s: string): string[] {
  return semAcento(s.toLowerCase()).split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !PARADAS.has(t)).map((t) => (t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t));
}

/** Códigos de erro citados no texto (E0932, e0314…), em maiúsculas e sem repetição. */
export function extrairCodigosErro(s: string): string[] {
  return [...new Set((s.match(/\bE\s?-?\d{4}\b/gi) || []).map((c) => c.replace(/[\s-]/g, "").toUpperCase()))];
}

interface Indexado { a: Artigo; tf: Map<string, number>; tam: number; titulo: Set<string>; tags: Set<string> }

function indexar(artigos: Artigo[]) {
  const docs: Indexado[] = artigos.map((a) => {
    const toks = tokenizar(`${a.titulo} ${a.tags.join(" ")} ${a.texto}`);
    const tf = new Map<string, number>(); for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    return { a, tf, tam: toks.length, titulo: new Set(tokenizar(a.titulo)), tags: new Set(tokenizar(a.tags.join(" "))) };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const media = docs.reduce((s, d) => s + d.tam, 0) / Math.max(1, docs.length);
  return { docs, df, media, n: docs.length };
}
const INDICE = indexar(ARTIGOS);

export interface Achado { artigo: Artigo; pontos: number }

/** Os `k` artigos mais relevantes. `codigos` = códigos de erro conhecidos (da pergunta ou da nota aberta). */
export function buscar(consulta: string, opcoes: { k?: number; codigos?: string[]; minimo?: number } = {}): Achado[] {
  const { k = 4, minimo = 2.5 } = opcoes;
  const codigos = new Set([...extrairCodigosErro(consulta), ...(opcoes.codigos || [])].map((c) => c.toUpperCase()));
  const q = tokenizar(consulta);
  const k1 = 1.4, b = 0.75;
  const achados: Achado[] = [];
  for (const d of INDICE.docs) {
    let pontos = 0;
    for (const t of new Set(q)) {
      const f = d.tf.get(t); if (!f) continue;
      const idf = Math.log(1 + (INDICE.n - (INDICE.df.get(t) || 0) + 0.5) / ((INDICE.df.get(t) || 0) + 0.5));
      pontos += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.tam) / INDICE.media)));
      if (d.titulo.has(t)) pontos += idf * 1.5;
      if (d.tags.has(t)) pontos += idf * 1.0;
    }
    const exato = (d.a.erros || []).some((e) => codigos.has(e));
    if (exato) pontos += 100;
    if (pontos >= minimo || exato) achados.push({ artigo: d.a, pontos });
  }
  return achados.sort((x, y) => y.pontos - x.pontos).slice(0, k);
}
