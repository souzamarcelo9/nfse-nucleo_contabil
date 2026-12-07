import test from "node:test";
import assert from "node:assert/strict";
import { consultarCnpj, normalizarBrasilApi, normalizarOpenCnpj, situacaoInativa } from "../src/lib/nfse/cnpj-consulta";

const CNPJ = "65450627000190";
const br = { razao_social: "NUCLEO LTDA", nome_fantasia: "Núcleo", email: "a@b.c", ddd_telefone_1: "(11) 3333-4444", descricao_situacao_cadastral: "ATIVA", cep: "02304-000", descricao_de_logradouro: "", descricao_tipo_de_logradouro: "RUA", logradouro: "DAS FLORES", numero: "10", complemento: "", bairro: "TUCURUVI", municipio: "SAO PAULO", uf: "SP", codigo_municipio_ibge: 3550308 };
const oc = { razao_social: "NUCLEO LTDA", estabelecimento: { nome_fantasia: "Núcleo", situacao_cadastral: "Ativa", tipo_logradouro: "RUA", logradouro: "DAS FLORES", numero: "10", bairro: "TUCURUVI", cep: "02304000", ddd1: "11", telefone1: "33334444", email: "a@b.c", cidade: { nome: "São Paulo", ibge_id: 3550308 }, estado: { sigla: "SP" } } };
const resp = (status: number, body?: any) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("normaliza BrasilAPI", () => {
  const d = normalizarBrasilApi(CNPJ, br);
  assert.equal(d.endereco.logradouro, "RUA DAS FLORES"); assert.equal(d.endereco.cep, "02304000"); assert.equal(d.endereco.codigoMunicipio, "3550308"); assert.equal(d.telefone, "1133334444");
});
test("normaliza OpenCNPJ (aninhado)", () => {
  const d = normalizarOpenCnpj(CNPJ, oc);
  assert.equal(d.razaoSocial, "NUCLEO LTDA"); assert.equal(d.endereco.municipio, "São Paulo"); assert.equal(d.endereco.uf, "SP"); assert.equal(d.endereco.codigoMunicipio, "3550308"); assert.equal(d.telefone, "1133334444");
});
test("usa BrasilAPI quando responde", async () => {
  const urls: string[] = [];
  const d = await consultarCnpj(CNPJ, async (u) => { urls.push(u); return resp(200, br) as any; });
  assert.equal(d.fonte, "brasilapi"); assert.equal(urls.length, 1);
});
test("cai para OpenCNPJ quando BrasilAPI falha (500/429/rede)", async () => {
  for (const falha of [() => resp(500), () => resp(429), () => { throw new Error("rede"); }]) {
    const d = await consultarCnpj(CNPJ, async (u) => (u.includes("brasilapi") ? (falha() as any) : (resp(200, oc) as any)));
    assert.equal(d.fonte, "opencnpj");
  }
});
test("404 nas duas = não encontrado; falha mista = indisponível", async () => {
  await assert.rejects(consultarCnpj(CNPJ, async () => resp(404) as any), /não encontrado/);
  await assert.rejects(consultarCnpj(CNPJ, async (u) => (u.includes("brasilapi") ? resp(404) : resp(500)) as any), /indisponível/);
});
test("CNPJ inválido nem chama a rede", async () => {
  await assert.rejects(consultarCnpj("123", async () => { throw new Error("não devia chamar"); }), /inválido/);
});
test("situação inativa", () => {
  assert.equal(situacaoInativa("ATIVA"), false); assert.equal(situacaoInativa("Ativa"), false); assert.equal(situacaoInativa(""), false); assert.equal(situacaoInativa("BAIXADA"), true);
});
