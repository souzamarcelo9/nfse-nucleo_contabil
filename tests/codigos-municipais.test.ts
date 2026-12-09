import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPRESA } from "./helpers";
import { FAIXA_CODIGOS, varrerCodigos } from "../src/lib/nfse/codigos";
import { montarDpsXml } from "../src/lib/nfse/layouts/dps-1.01";
import { municipioPorIbge } from "../src/lib/nfse/municipios";

test("varrerCodigos: acha os habilitados, ordena e testa os 99", async () => {
  const ok = new Set(["097", "003", "098"]);
  const r = await varrerCodigos(async (c) => ({ habilitado: ok.has(c), aliquota: ok.has(c) ? 2 : null }));
  assert.deepEqual(r.achados.map((a) => a.c), ["003", "097", "098"]);
  assert.equal(r.testados, 99); assert.equal(r.parcial, false); assert.equal(FAIXA_CODIGOS.length, 99);
});

test("varrerCodigos: falha de rede em um código não derruba a lista; orçamento de tempo marca parcial", async () => {
  const r = await varrerCodigos(async (c) => { if (c === "010") throw new Error("rede"); return { habilitado: c === "097", aliquota: 2 }; });
  assert.deepEqual(r.achados.map((a) => a.c), ["097"]); assert.equal(r.testados, 98);
  let t = 0;
  const p = await varrerCodigos(async () => ({ habilitado: false, aliquota: null }), { concorrencia: 1, orcamentoMs: 10, agora: () => (t += 4) });
  assert.equal(p.parcial, true); assert.ok(p.testados < 99);
});

test("São Paulo: código complementar opcional, sem sugestão fixa; DPS sem cTribMun quando em branco ou 000", () => {
  const sp = municipioPorIbge("3550308");
  assert.equal(sp.cTribMunObrigatorio, false); assert.equal(sp.sugerirCTribMun("040101"), "");
  const base = { ambiente: "producao" as const, dhEmi: "2026-12-09T10:00:00-03:00", dCompet: "2026-12-09", nDPS: 5, incluirIM: false, cTribNac: "040101", discriminacao: "Consulta", valor: 475, issRetido: false, empresa: EMPRESA, tomador: { cpfCnpj: "28170790867", nome: "Fulano" } };
  assert.ok(!montarDpsXml({ ...base, cTribMun: "" }).includes("<cTribMun>"));
  assert.ok(!montarDpsXml({ ...base, cTribMun: "000" }).includes("<cTribMun>"));
  assert.match(montarDpsXml({ ...base, cTribMun: "097" }), /<cTribNac>040101<\/cTribNac><cTribMun>097<\/cTribMun>/);
});
