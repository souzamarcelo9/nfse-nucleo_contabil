import test from "node:test";
import assert from "node:assert/strict";
import { nfseConfereComEntrada } from "../src/lib/nfse/xml/confere";
import { idContador, serieDaEmpresa } from "../src/lib/nfse/numeracao";
import fs from "node:fs";
const xml = fs.readFileSync(new URL("./fixtures/nfse-simples-real.xml", import.meta.url), "utf8");
const base = { tomador: { cpfCnpj: "09954396721", nome: "x" }, cTribNac: "171901", valor: 10, discriminacao: "TESTE PRODUÇÃO RESTRITA — notas de teste, sem validade fiscal (NUCLEO ORGANIZACAO CONTABIL LTDA)" };

test("confere: mesma nota é reconhecida; valor/tomador/serviço diferentes não", () => {
  assert.equal(nfseConfereComEntrada(xml, base), true);
  assert.equal(nfseConfereComEntrada(xml, { ...base, valor: 11 }), false);
  assert.equal(nfseConfereComEntrada(xml, { ...base, tomador: { cpfCnpj: "21407072811", nome: "x" } }), false);
  assert.equal(nfseConfereComEntrada(xml, { ...base, cTribNac: "040101" }), false);
  assert.equal(nfseConfereComEntrada("<x/>", base), false);
});
test("série padrão do portal é 10 e o contador da série 1 mantém o nome antigo", () => {
  assert.equal(serieDaEmpresa({}), "10"); assert.equal(serieDaEmpresa({ serieDps: "7" }), "7");
  assert.equal(idContador("producao", "1"), "nfse_producao"); assert.equal(idContador("producao", "10"), "nfse_producao_10");
});
