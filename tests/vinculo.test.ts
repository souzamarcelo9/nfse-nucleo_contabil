import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirVinculo, type NfseLida, type NotaParaVinculo } from "../src/lib/nfse/vinculo";

const nota: NotaParaVinculo = { status: "rejeitada", empresaCnpj: "26.569.397/0001-20", ambiente: "producao", valor: 14216, tomador: { cpfCnpj: "28170790867" } };
const xml: NfseLida = { chave: "X", numero: "15", ambiente: "producao", valorServico: 14216, prestador: { cnpj: "26569397000120" }, tomador: { doc: "281.707.908-67" } };

test("vínculo: confere prestador, ambiente, tomador e valor", () => {
  assert.equal(conferirVinculo(nota, xml), null);
  assert.equal(conferirVinculo({ ...nota, status: "erro" }, xml), null);
  assert.match(conferirVinculo({ ...nota, status: "autorizada" }, xml)!, /rejeitada ou com falha/);
  assert.match(conferirVinculo({ ...nota, emissor: "paulistana" }, xml)!, /Paulistana/);
  assert.match(conferirVinculo(nota, { ...xml, prestador: { cnpj: "11111111000191" } })!, /prestador/);
  assert.match(conferirVinculo(nota, { ...xml, ambiente: "homologacao" })!, /produção restrita/);
  assert.match(conferirVinculo(nota, { ...xml, tomador: { doc: "99999999999" } })!, /tomador/);
  assert.match(conferirVinculo(nota, { ...xml, valorServico: 14216.5 })!, /valor/);
  assert.equal(conferirVinculo({ ...nota, tomador: undefined }, xml), null); // nota sem tomador identificado
});
