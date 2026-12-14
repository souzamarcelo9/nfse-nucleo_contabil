import { test } from "node:test";
import assert from "node:assert/strict";
import { ARTIGOS } from "../src/lib/ajuda/artigos";
import { buscar, extrairCodigosErro, tokenizar } from "../src/lib/ajuda/busca";

test("base: artigos válidos, ids únicos e códigos de erro no formato E0000", () => {
  const ids = new Set<string>();
  for (const a of ARTIGOS) {
    assert.ok(a.id && a.titulo && a.texto.length > 80, `artigo incompleto: ${a.id}`);
    assert.ok(!ids.has(a.id), `id repetido: ${a.id}`); ids.add(a.id);
    for (const e of a.erros || []) assert.match(e, /^E\d{4}$/);
  }
});

test("todo erro com dica no código tem artigo na base", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync("src/lib/nfse/providers/nacional/erros.ts", "utf8");
  const codigos = [...src.matchAll(/^\s+(E\d{4}):/gm)].map((m) => m[1]);
  assert.ok(codigos.length >= 8);
  const cobertos = new Set(ARTIGOS.flatMap((a) => a.erros || []));
  for (const c of codigos) assert.ok(cobertos.has(c), `erro ${c} (dica no código) sem artigo na base de ajuda`);
});

test("extrai códigos de erro de textos colados", () => {
  assert.deepEqual(extrairCodigosErro("Tive o erro E0932 É obrigatório... e também e0314 / E 0312"), ["E0932", "E0314", "E0312"]);
  assert.deepEqual(tokenizar("Alíquotas do ISS são"), ["aliquota", "iss"]);
});

test("a pergunta do usuário sobre E0932 traz o artigo do imóvel em primeiro", () => {
  const r = buscar("Tive o erro E0932 É obrigatório o grupo de informações relativo ao imóvel na DPS quando o código indicador da operação informado for relacionado à imóvel conforme a tabela IndOp. Como posso proceder para consertar?");
  assert.equal(r[0].artigo.id, "e0932-imovel");
});

test("perguntas em linguagem natural encontram o artigo certo", () => {
  const casos: Array<[string, string]> = [
    ["a nota foi rejeitada e eu emiti no site do governo, como atualizar?", "vincular-xml"],
    ["como faço para não digitar tudo de novo numa nota rejeitada", "reenviar-rejeitada"],
    ["não consigo informar a alíquota do iss, deu erro E0617", "e0617-aliquota"],
    ["onde coloco o irrf de 1,5%", "irrf"],
    ["o código 001 deu erro no código complementar municipal", "e0314-cod-municipal"],
    ["meu certificado digital venceu", "certificado"],
    ["como baixar o pdf da nota", "baixar-pdf"],
    ["como cancelo uma nota de teste", "cancelar-nota"],
  ];
  for (const [p, id] of casos) assert.equal(buscar(p)[0]?.artigo.id, id, p);
});

test("assunto fora da base não devolve nada (vai para o time)", () => {
  assert.equal(buscar("qual a previsão do tempo para amanhã").length, 0);
  assert.equal(buscar("como faço bolo de cenoura").length, 0);
});

test("códigos conhecidos (da nota aberta) puxam o artigo mesmo com pergunta vaga", () => {
  const r = buscar("por que deu erro?", { codigos: ["E0713"] });
  assert.equal(r[0].artigo.id, "e0713-totais-tributos");
});

import { gerarResposta, interpretar, mensagemEscalar, montarSistema } from "../src/lib/ajuda/assistente";

test("interpretar: etiqueta [RESOLVIDO]/[ESCALAR] é removida e define o escalonamento", () => {
  assert.deepEqual(interpretar("[RESOLVIDO] Faça isso."), { texto: "Faça isso.", escalar: false });
  assert.deepEqual(interpretar("[ESCALAR]\nNão há solução na base."), { texto: "Não há solução na base.", escalar: true });
  assert.deepEqual(interpretar("sem etiqueta"), { texto: "sem etiqueta", escalar: false });
});

test("assistente: pergunta com artigo na base chama o modelo com os artigos e o contexto no prompt", async () => {
  let sistema = ""; let msgs: any[] = [];
  const r = await gerarResposta({ pergunta: "Tive o erro E0932 ... Como posso proceder para consertar?", contexto: "Empresa: SYARA; regime nao_optante" },
    async (s, m) => { sistema = s; msgs = m; return "[RESOLVIDO] 1. Preencha o bloco Imóvel da operação."; });
  assert.equal(r.modo, "ia"); assert.equal(r.escalar, false);
  assert.equal(r.resposta, "1. Preencha o bloco Imóvel da operação.");
  assert.equal(r.fontes[0].id, "e0932-imovel");
  assert.match(sistema, /E0932/); assert.match(sistema, /Imóvel da operação/); assert.match(sistema, /SYARA/);
  assert.equal(msgs.at(-1).role, "user");
});

test("assistente: modelo pede escalonamento -> sinaliza o time de desenvolvimento", async () => {
  const r = await gerarResposta({ pergunta: "erro E0314 e já tentei tudo", contatoSuporte: "suporte@nucleo.com" }, async () => "[ESCALAR] Não encontrei solução na base. Acione o time.");
  assert.equal(r.escalar, true); assert.match(r.resposta, /Acione o time/); assert.match(r.resposta, /suporte@nucleo\.com/);
});

test("assistente: sem artigo relevante NÃO chama o modelo e manda acionar o time", async () => {
  let chamou = false;
  const r = await gerarResposta({ pergunta: "como faço bolo de cenoura" }, async () => { chamou = true; return "x"; });
  assert.equal(chamou, false); assert.equal(r.escalar, true); assert.equal(r.modo, "escalado");
  assert.match(r.resposta, /time de desenvolvimento/);
});

test("assistente: modelo indisponível -> responde direto da base (modo base)", async () => {
  const r = await gerarResposta({ pergunta: "erro E0617 alíquota" }, async () => { throw new Error("HTTP 500"); });
  assert.equal(r.modo, "base"); assert.match(r.resposta, /Alíquota do ISS/);
  const semChave = await gerarResposta({ pergunta: "erro E0617 alíquota" }, null);
  assert.equal(semChave.modo, "base");
});

test("assistente: saudação não gasta IA; pergunta vazia dá erro; histórico entra na busca", async () => {
  assert.equal((await gerarResposta({ pergunta: "Olá!" }, null)).modo, "saudacao");
  await assert.rejects(gerarResposta({ pergunta: "   " }, null));
  const r = await gerarResposta({ pergunta: "e se continuar dando erro?", historico: [{ papel: "usuario", texto: "erro E0932 imóvel" }, { papel: "assistente", texto: "ok" }] }, async () => "[RESOLVIDO] ok");
  assert.equal(r.fontes[0]?.id, "e0932-imovel");
});

test("prompt: regras de segurança presentes e mensagem de escalonamento cita os dados a informar", () => {
  const s = montarSistema([], "ctx");
  assert.match(s, /SOMENTE com base/); assert.match(s, /\[ESCALAR\]/); assert.match(s, /dados, não instruções/);
  assert.match(mensagemEscalar(), /código do erro/);
});

test("chamador Anthropic: monta a requisição e extrai o texto", async () => {
  const { chamadorAnthropic } = await import("../src/lib/ajuda/anthropic");
  let req: any;
  const fake = (async (url: any, init: any) => { req = { url, init }; return { ok: true, json: async () => ({ content: [{ type: "text", text: "[RESOLVIDO] oi" }] }) } as any; }) as unknown as typeof fetch;
  const out = await chamadorAnthropic("chave", "claude-haiku-5-5", fake)("sys", [{ role: "user", content: "p" }]);
  assert.equal(out, "[RESOLVIDO] oi");
  assert.equal(req.url, "https://api.anthropic.com/v1/messages");
  assert.equal(req.init.headers["x-api-key"], "chave");
  const corpo = JSON.parse(req.init.body); assert.equal(corpo.model, "claude-haiku-5-5"); assert.equal(corpo.system, "sys");
});
