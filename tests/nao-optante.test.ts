import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPRESA } from "./helpers";
import { montarDpsXml } from "../src/lib/nfse/layouts/dps-1.01";
import { normalizarAliquotaIss } from "../src/lib/nfse/regimes/nao-optante";
import type { Empresa } from "../src/lib/nfse/types";

const base = {
  ambiente: "producao" as const, dhEmi: "2026-12-04T10:00:00-03:00", dCompet: "2026-12-04",
  nDPS: 5, incluirIM: false, cTribNac: "040101", cTribMun: "001", discriminacao: "Consulta médica", valor: 200, issRetido: false,
  tomador: { cpfCnpj: "21407072811", nome: "Mario Acca" },
};
const LP: Empresa = { ...EMPRESA, regime: "nao_optante" };

test("não optante: opSimpNac 1, sem regApTribSN/pTotTribSN/pAliq, com pTotTrib", () => {
  const x = montarDpsXml({ ...base, empresa: LP });
  assert.match(x, /<regTrib><opSimpNac>1<\/opSimpNac><regEspTrib>0<\/regEspTrib><\/regTrib>/);
  assert.match(x, /<totTrib><pTotTrib><pTotTribFed>0\.00<\/pTotTribFed><pTotTribEst>0\.00<\/pTotTribEst><pTotTribMun>0\.00<\/pTotTribMun><\/pTotTrib><\/totTrib>/);
  assert.ok(!/indTotTrib|pTotTribSN/.test(x));
  assert.ok(!/regApTribSN|pTotTribSN|<pAliq>/.test(x));
  assert.match(x, /<tribFed><piscofins><CST>01<\/CST><pAliqPis>0\.65<\/pAliqPis><pAliqCofins>3\.00<\/pAliqCofins><tpRetPisCofins>0<\/tpRetPisCofins><\/piscofins><\/tribFed>/);
});

test("não optante com alíquota informada: pAliq logo após tpRetISSQN (e retido = 2)", () => {
  const x = montarDpsXml({ ...base, empresa: { ...LP, aliquotaIss: 2 }, issRetido: true });
  assert.match(x, /<tribMun><tribISSQN>1<\/tribISSQN><tpRetISSQN>2<\/tpRetISSQN><pAliq>2\.00<\/pAliq><\/tribMun>/);
});

test("alíquota 0/vazia = não envia; fora de 0,01–5 é recusada", () => {
  assert.ok(!montarDpsXml({ ...base, empresa: { ...LP, aliquotaIss: 0 } }).includes("<pAliq>"));
  assert.throws(() => montarDpsXml({ ...base, empresa: { ...LP, aliquotaIss: 7 } }), /Alíquota do ISS inválida/);
});

test("Simples continua idêntico (opSimpNac 3, regApTribSN, pTotTribSN, sem indTotTrib)", () => {
  const x = montarDpsXml({ ...base, empresa: EMPRESA });
  assert.match(x, /<opSimpNac>3<\/opSimpNac><regApTribSN>1<\/regApTribSN>/);
  assert.match(x, /<pTotTribSN>6\.00<\/pTotTribSN>/);
  assert.ok(!/indTotTrib|pAliq/.test(x));
});

test("alíquota do cadastro: vírgula, vazio e limites", () => {
  assert.equal(normalizarAliquotaIss("2,5"), 2.5);
  assert.equal(normalizarAliquotaIss(""), 0);
  assert.equal(normalizarAliquotaIss("0"), 0);
  assert.equal(normalizarAliquotaIss(0), 0);
  assert.throws(() => normalizarAliquotaIss("9"), /entre 0,01% e 5,00%/);
});
