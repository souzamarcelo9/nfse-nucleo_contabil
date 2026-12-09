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
const host = (u: string) => new URL(u).host;
test("usa a primeira fonte que responde (consultas em paralelo)", async () => {
  const d = await consultarCnpj(CNPJ, async (u) => (host(u) === "brasilapi.com.br" ? (resp(200, br) as any) : (resp(500) as any)));
  assert.equal(d.fonte, "brasilapi");
});
test("se BrasilAPI e Minha Receita falham, o OpenCNPJ atende (500/429/rede)", async () => {
  for (const falha of [() => resp(500), () => resp(429), () => { throw new Error("rede"); }]) {
    const d = await consultarCnpj(CNPJ, async (u) => (host(u) === "api.opencnpj.com.br" ? (resp(200, oc) as any) : host(u) === "viacep.com.br" ? (resp(404) as any) : (falha() as any)));
    assert.equal(d.fonte, "opencnpj");
  }
});
test("reserva: CNPJ.ws e ReceitaWS só entram quando as três principais falham", async () => {
  const visitados: string[] = [];
  const rw = { status: "OK", nome: "NUCLEO LTDA", fantasia: "Núcleo", situacao: "ATIVA", logradouro: "RUA DAS FLORES", numero: "10", bairro: "TUCURUVI", municipio: "SAO PAULO", uf: "SP", cep: "02.304-000", email: "a@b.c", telefone: "(11) 3333-4444/ (11) 2222-1111" };
  const d = await consultarCnpj(CNPJ, async (u) => {
    visitados.push(host(u));
    if (host(u) === "receitaws.com.br") return resp(200, rw) as any;
    if (host(u) === "viacep.com.br") return resp(200, { ibge: "3550308" }) as any;
    return resp(503) as any;
  });
  assert.equal(d.fonte, "receitaws"); assert.equal(d.telefone, "1133334444"); assert.equal(d.endereco.cep, "02304000");
  assert.equal(d.endereco.codigoMunicipio, "3550308"); // completado pelo CEP (ViaCEP)
  assert.ok(visitados.includes("publica.cnpj.ws"));
});
test("duas fontes com 404 = não encontrado; senão a mensagem lista o que cada fonte respondeu", async () => {
  await assert.rejects(consultarCnpj(CNPJ, async () => resp(404) as any), /não encontrado/i);
  await assert.rejects(consultarCnpj(CNPJ, async (u) => (host(u) === "brasilapi.com.br" ? resp(403) : resp(500)) as any), /indisponível.*BrasilAPI: HTTP 403.*OpenCNPJ: HTTP 500/);
  await assert.rejects(consultarCnpj(CNPJ, async () => { throw new Error("rede"); }), /sem conexão/);
});
test("CNPJ inválido nem chama a rede", async () => {
  await assert.rejects(consultarCnpj("123", async () => { throw new Error("não devia chamar"); }), /inválido/);
});
test("situação inativa", () => {
  assert.equal(situacaoInativa("ATIVA"), false); assert.equal(situacaoInativa("Ativa"), false); assert.equal(situacaoInativa(""), false); assert.equal(situacaoInativa("BAIXADA"), true);
});
