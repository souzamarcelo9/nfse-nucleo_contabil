import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPRESA } from "./helpers";
import { montarDpsXml } from "../src/lib/nfse/layouts/dps-1.01";
import { montarXmlRps, trechosTomador, type DadosRps } from "../src/lib/nfse/providers/paulistana/xml";
import { validarEntrada } from "../src/lib/nfse/providers/paulistana/entrada";
import { faltasEnderecoNacional, normalizarEndereco, normalizarInscricaoMunicipal } from "../src/lib/nfse/tomador";
import type { EnderecoTomador } from "../src/lib/nfse/types";

const END: EnderecoTomador = { cep: "04501-000", logradouro: "Avenida do Líbano & Cia", numero: "661", complemento: "Sala 2", bairro: "Ibirapuera", municipio: "São Paulo", uf: "sp", codigoMunicipio: "3550308" };
const base = {
  ambiente: "producao" as const, dhEmi: "2026-12-04T10:00:00-03:00", dCompet: "2026-12-04", nDPS: 5, incluirIM: false, cTribNac: "040101", cTribMun: "001",
  discriminacao: "Consulta", valor: 200, issRetido: false, empresa: EMPRESA,
};

test("normalizarEndereco: limpa, maiúscula na UF, vazio vira undefined, valida CEP/IBGE", () => {
  const n = normalizarEndereco(END)!;
  assert.equal(n.cep, "04501000"); assert.equal(n.uf, "SP");
  assert.equal(normalizarEndereco({ cep: "", logradouro: " " }), undefined);
  assert.throws(() => normalizarEndereco({ cep: "123" }), /CEP/);
  assert.throws(() => normalizarEndereco({ codigoMunicipio: "355" }), /IBGE/);
  assert.throws(() => normalizarInscricaoMunicipal("1".repeat(13)), /12 dígitos/);
});

test("faltasEnderecoNacional: lista o que falta quando há endereço parcial", () => {
  assert.deepEqual(faltasEnderecoNacional(undefined), []);
  assert.deepEqual(faltasEnderecoNacional(normalizarEndereco(END)), []);
  assert.deepEqual(faltasEnderecoNacional(normalizarEndereco({ logradouro: "Rua A" })), ["CEP", "bairro", "município (código IBGE)"]);
});

test("DPS nacional: <end><endNac> entre xNome e fone, IM antes do xNome, com escape e S/N", () => {
  const e = normalizarEndereco(END)!;
  const x = montarDpsXml({ ...base, tomador: { cpfCnpj: "36542025000164", nome: "Brq", fone: "11999998888", email: "a@b.c", inscricaoMunicipal: "12345678", endereco: e } });
  assert.match(x, /<toma><CNPJ>36542025000164<\/CNPJ><IM>12345678<\/IM><xNome>Brq<\/xNome><end><endNac><cMun>3550308<\/cMun><CEP>04501000<\/CEP><\/endNac><xLgr>Avenida do Líbano &amp; Cia<\/xLgr><nro>661<\/nro><xCpl>Sala 2<\/xCpl><xBairro>Ibirapuera<\/xBairro><\/end><fone>11999998888<\/fone><email>a@b.c<\/email><\/toma>/);
  const sn = montarDpsXml({ ...base, tomador: { cpfCnpj: "21407072811", nome: "Mario", endereco: { ...e, numero: "", complemento: "" } } });
  assert.match(sn, /<nro>S\/N<\/nro><xBairro>/); assert.ok(!sn.includes("<xCpl>"));
});

test("DPS nacional: sem endereço (ou incompleto) não gera <end>", () => {
  assert.ok(!montarDpsXml({ ...base, tomador: { cpfCnpj: "21407072811", nome: "Mario" } }).includes("<end>"));
  assert.ok(!montarDpsXml({ ...base, tomador: { cpfCnpj: "21407072811", nome: "Mario", endereco: normalizarEndereco({ logradouro: "Rua A" }) } }).includes("<end>"));
});

const rps: DadosRps = {
  inscricaoMunicipal: "12345678", serie: "NUCLE", numero: 5, dataEmissao: "2026-12-04", issRetido: false, valor: 200, codigoServico: "04030", aliquota: 0.02,
  tomador: { cpfCnpj: "36542025000164", nome: "Brq" }, discriminacao: "Consulta", retencoes: { pis: 0, cofins: 0, csll: 0 }, tipoRetencao: "0",
  nbs: "123012100", cLocPrestacao: "3550308", cClassTrib: "200029", cIndOp: "030101", indFinal: 0,
};

test("Paulistana: EnderecoTomador/EmailTomador/IM na ordem do XSD e truncados", () => {
  const e = normalizarEndereco({ ...END, logradouro: "R".repeat(80), complemento: "C".repeat(50) })!;
  const x = montarXmlRps({ ...rps, tomador: { ...rps.tomador, email: "x@y.z", inscricaoMunicipal: "98765432", endereco: e } }, "SIG");
  assert.match(x, /<\/CPFCNPJTomador><InscricaoMunicipalTomador>98765432<\/InscricaoMunicipalTomador><RazaoSocialTomador>Brq<\/RazaoSocialTomador><EnderecoTomador><Logradouro>R{50}<\/Logradouro><NumeroEndereco>661<\/NumeroEndereco><ComplementoEndereco>C{30}<\/ComplementoEndereco><Bairro>Ibirapuera<\/Bairro><Cidade>3550308<\/Cidade><UF>SP<\/UF><CEP>04501000<\/CEP><\/EnderecoTomador><EmailTomador>x@y\.z<\/EmailTomador><Discriminacao>/);
});

test("Paulistana: sem dados extras o XML não muda; IM de tomador de outra UF é ignorada", () => {
  const x = montarXmlRps(rps, "SIG");
  assert.ok(!/EnderecoTomador|EmailTomador|InscricaoMunicipalTomador/.test(x));
  const mg = trechosTomador({ ...rps.tomador, inscricaoMunicipal: "123", endereco: normalizarEndereco({ ...END, uf: "MG" }) });
  assert.equal(mg.im, ""); assert.ok(mg.end.includes("<UF>MG</UF>"));
});

test("Paulistana validarEntrada repassa endereço, e-mail e IM normalizados", () => {
  const emp = { ...EMPRESA, regime: "nao_optante", inscricaoMunicipal: "12345678" } as any;
  const v = validarEntrada({
    chaveIdempotencia: "abcdefghijklmnop1234", tomador: { cpfCnpj: "36542025000164", nome: "Brq", email: "x@y.z", inscricaoMunicipal: "1234", endereco: END }, cTribNac: "", discriminacao: "Consulta", valor: 200, issRetido: false,
    paulistana: { codigoServico: "04030", aliquota: 2, tipoRetencao: "0", nbs: "123012100", cClassTrib: "200029", cIndOp: "030101" },
  } as any, emp);
  assert.equal(v.endereco?.cep, "04501000"); assert.equal(v.email, "x@y.z"); assert.equal(v.inscricaoMunicipal, "1234");
});
