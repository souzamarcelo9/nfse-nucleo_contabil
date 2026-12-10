import type { ErroSefin } from "../../types";

/** A Sefin devolve a lista de erros em JSON, mas a capitalização das chaves
 * (codigo/Codigo) e o formato (array, objeto único, texto) variam entre as
 * rotas — normaliza tudo para { codigo, descricao, complemento }. */
export function normalizarErros(bruto: unknown): ErroSefin[] {
  const itens: unknown[] = Array.isArray(bruto) ? bruto : bruto ? [bruto] : [];
  const saida: ErroSefin[] = [];
  for (const e of itens) {
    if (typeof e === "string") { saida.push({ codigo: "", descricao: e, complemento: "" }); continue; }
    if (!e || typeof e !== "object") continue;
    const obj = e as Record<string, unknown>;
    const pega = (...nomes: string[]) => {
      for (const k of Object.keys(obj)) if (nomes.includes(k.toLowerCase()) && obj[k] != null && obj[k] !== "") return String(obj[k]);
      return "";
    };
    const codigo = pega("codigo", "code", "cod");
    const descricao = pega("descricao", "mensagem", "message", "msg", "detail", "title");
    const complemento = pega("complemento", "detalhe", "detalhes");
    saida.push(codigo || descricao || complemento ? { codigo, descricao, complemento } : { codigo: "", descricao: JSON.stringify(obj).slice(0, 400), complemento: "" });
  }
  return saida;
}

/** Erros da resposta HTTP: tenta `erros`, `erro`, `errors`, e por fim o corpo inteiro. */
export function extrairErrosDaResposta(corpo: unknown): ErroSefin[] {
  if (corpo && typeof corpo === "object") {
    const c = corpo as Record<string, unknown>;
    const lista = normalizarErros(c.erros || c.erro || c.errors || c.Erros || c.Erro);
    if (lista.length) return lista;
    if (c.mensagem || c.message || c.title) return normalizarErros(c);
  }
  return [];
}

export function brutoDaResposta(corpo: unknown): string {
  const t = typeof corpo === "string" ? corpo : JSON.stringify(corpo ?? "");
  return String(t).slice(0, 2000);
}

/** Texto curto a partir da lista de erros da Sefin. */
export function resumirErros(erros: unknown, http?: number): string {
  const lista = normalizarErros(erros);
  if (!lista.length) return `A Sefin Nacional rejeitou o pedido sem detalhar o motivo${http ? ` (HTTP ${http})` : ""}.`;
  return lista.map((e) => [e.codigo, e.descricao].filter(Boolean).join(" — ") + (e.complemento ? ` (${e.complemento})` : "")).join(" | ");
}

/** Dicas em português para os erros mais comuns (mostradas ao lado do erro oficial). */
export const DICAS_ERROS: Record<string, string> = {
  E0312: "O município não administra este código de tributação nacional nesta competência. Confira o serviço e o código complementar municipal da empresa.",
  E0314: "O código complementar municipal informado não existe para este serviço neste município. Na emissão, use \"Ver códigos do município\" para escolher um código válido — ou deixe o campo em branco, pois ele é opcional no leiaute.",
  E0120: "O município não exige inscrição municipal para este contribuinte no Sistema Nacional — o sistema reenvia sem ela automaticamente.",
  E0617: "Este município está ativo no Sistema Nacional e define a alíquota do ISS sozinho: deixe o campo \"Alíquota do ISS\" em branco no cadastro da empresa.",
  E0619: "Para este prestador o município não define a alíquota: informe a alíquota do ISS (%) no cadastro da empresa (confirme com o contador).",
  E0932: "A Sefin exige o grupo do imóvel para este indicador de operação. Informe o CIB ou o endereço do imóvel na emissão.",
  E0713: "Para empresa não optante do Simples não se informa o indicador nem o percentual do Simples no total de tributos; o sistema envia os percentuais federal/estadual/municipal do cadastro da empresa. Se aparecer de novo, confira se o regime da empresa está correto.",
  E0116: "O município exige a inscrição municipal do prestador. Preencha-a no cadastro da empresa.",
  E0822: "O cancelamento está fora do prazo permitido pelo município.",
  E0823: "O cancelamento excede o valor permitido pelo município.",
};
