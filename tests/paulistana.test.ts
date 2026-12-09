import { test, mock } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { certificadoDeTeste, EMPRESA } from "./helpers";
import { calcularRetencoes, calcularIrrf, valoresRetencaoXml, TIPOS_RETENCAO } from "../src/lib/nfse/providers/paulistana/retencao";
import { lerRetorno, linkNfse, montarXmlRps, normalizarResposta, type DadosRps } from "../src/lib/nfse/providers/paulistana/xml";
import { cancelarNfe, emitirRps } from "../src/lib/nfse/providers/paulistana";
import { validarEntrada } from "../src/lib/nfse/providers/paulistana/entrada";
import type { Empresa, EntradaEmissao } from "../src/lib/nfse/types";

const { keyPem, certPem } = certificadoDeTeste();
const cred = { keyPem, certPem };
const rps: DadosRps = {
  inscricaoMunicipal: "12345678", serie: "NUCLE", numero: 5, dataEmissao: "2026-12-04", issRetido: false, valor: 200, codigoServico: "04030", aliquota: 0.02,
  tomador: { cpfCnpj: "21407072811", nome: "Mario Acca" }, discriminacao: "Consulta", retencoes: { pis: 0, cofins: 0, csll: 0 }, tipoRetencao: "0",
  nbs: "123012100", cLocPrestacao: "3550308", cClassTrib: "200029", cIndOp: "030101", indFinal: 1,
};
const soap = (xml: string) => `<soap:Envelope><soap:Body><R><RetornoXML>${xml.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</RetornoXML></R></soap:Body></soap:Envelope>`;
const OK = '<RetornoEnvioLoteRPS><Cabecalho><Sucesso>true</Sucesso></Cabecalho><ChaveNFe><InscricaoPrestador>12345678</InscricaoPrestador><NumeroNFe>987</NumeroNFe><CodigoVerificacao>AB12CD34</CodigoVerificacao></ChaveNFe></RetornoEnvioLoteRPS>';
const TESTE_OK = '<RetornoEnvioLoteRPS><Cabecalho><Sucesso>true</Sucesso></Cabecalho></RetornoEnvioLoteRPS>';
const ERRO = '<RetornoEnvioLoteRPS><Cabecalho><Sucesso>false</Sucesso></Cabecalho><Erro><Codigo>1305</Codigo><Descricao>Serviço não permitido para o prestador</Descricao></Erro></RetornoEnvioLoteRPS>';

test("retenções: tipos 0/3/4/8/9 calculam PIS 0,65%, COFINS 3%, CSLL 1%", () => {
  assert.deepEqual(calcularRetencoes(200, "0"), { pis: 0, cofins: 0, csll: 0 });
  assert.deepEqual(calcularRetencoes(200, "3"), { pis: 1.3, cofins: 6, csll: 2 });
  assert.deepEqual(calcularRetencoes(200, "4"), { pis: 1.3, cofins: 6, csll: 0 });
  assert.deepEqual(calcularRetencoes(200, "8"), { pis: 0, cofins: 0, csll: 2 });
  assert.deepEqual(calcularRetencoes(200, "9"), { pis: 1.3, cofins: 0, csll: 2 });
  assert.deepEqual(Object.keys(TIPOS_RETENCAO), ["0", "3", "4", "5", "6", "7", "8", "9"]);
  assert.throws(() => calcularRetencoes(200, "1"), /inválido/);
});

test("RPS: tomador PF/PJ/não identificado e valores retidos", () => {
  assert.match(montarXmlRps(rps, "SIG"), /<CPF>21407072811<\/CPF>.*<RazaoSocialTomador>Mario Acca/);
  const pj = montarXmlRps({ ...rps, tomador: { cpfCnpj: "36542025000164", nome: "Brq" }, retencoes: calcularRetencoes(200, "3"), tipoRetencao: "3", indFinal: 0 }, "SIG");
  assert.match(pj, /<CNPJ>36542025000164<\/CNPJ>/);
  assert.match(pj, /<ValorPIS>0\.00<\/ValorPIS><ValorCOFINS>0\.00<\/ValorCOFINS><ValorINSS>0\.00<\/ValorINSS><ValorIR>0\.00<\/ValorIR><ValorCSLL>9\.30<\/ValorCSLL>/);
  assert.match(pj, /<indFinal>0<\/indFinal>/);
  // RetencaoPisCofins fica depois da Discriminacao e antes do ValorFinalCobrado (ordem do XSD v02-5)
  assert.match(pj, /<\/Discriminacao><RetencaoPisCofins>3<\/RetencaoPisCofins><ValorFinalCobrado>/);
  assert.match(montarXmlRps(rps, "SIG"), /<\/Discriminacao><RetencaoPisCofins>0<\/RetencaoPisCofins><ValorFinalCobrado>/);
  const sem = montarXmlRps({ ...rps, tomador: { cpfCnpj: "", nome: "" } }, "SIG");
  assert.match(sem, /<NaoNIF>0<\/NaoNIF>/); assert.ok(!sem.includes("RazaoSocialTomador"));
  assert.match(montarXmlRps(rps, "SIG"), /<cClassTrib>200029<\/cClassTrib>.*<\/IBSCBS><\/RPS>$/);
});

test("retorno: sucesso com NFS-e, teste sem NFS-e, erro e falha SOAP", () => {
  const ok = lerRetorno(normalizarResposta(soap(OK)));
  assert.equal(ok.sucesso, true); assert.equal(ok.chaveNfe?.numeroNfe, "987"); assert.equal(ok.resumo, "NFS-e nº 987 emitida.");
  const t = lerRetorno(normalizarResposta(soap(TESTE_OK)));
  assert.equal(t.sucesso, true); assert.equal(t.chaveNfe, undefined);
  const e = lerRetorno(normalizarResposta(soap(ERRO)));
  assert.equal(e.sucesso, false); assert.equal(e.erros[0].codigo, "1305"); assert.match(e.resumo, /1305 Serviço não permitido/);
  const f = lerRetorno("<soap:Fault><soap:Reason><soap:Text>Falha de schema</soap:Text></soap:Reason></soap:Fault>");
  assert.equal(f.sucesso, null); assert.equal(f.erros[0].descricao, "Falha de schema");
});

test("link da nota na Prefeitura", () => {
  assert.equal(linkNfse({ inscricaoPrestador: "12345678", numeroNfe: "000987", codigoVerificacao: "AB12-CD34" }), "https://nfe.prefeitura.sp.gov.br/contribuinte/notaprint.aspx?inscricao=12345678&nf=987&verificacao=AB12CD34");
  assert.equal(linkNfse({ inscricaoPrestador: "1", numeroNfe: "", codigoVerificacao: "X" }), null);
});

test("emitirRps: testes usam TesteEnvioLoteRPS (validada), produção usa EnvioLoteRPS (com número)", async () => {
  const corpos: string[] = [];
  const m = mock.method(axios, "post", async (_u: string, corpo: string) => { corpos.push(corpo); return { status: 200, data: soap(corpos.length === 1 ? TESTE_OK : OK) }; });
  try {
    const t = await emitirRps({ cnpj: "65450627000190", rps, cred, ambiente: "homologacao" });
    assert.equal(t.ok, true); assert.equal(t.teste, true); assert.match(corpos[0], /<TesteEnvioLoteRPSRequest/); assert.match(t.pedidoXml, /<Signature/);
    const p = await emitirRps({ cnpj: "65450627000190", rps, cred, ambiente: "producao" });
    assert.equal(p.ok, true); assert.equal(p.teste, false); assert.match(corpos[1], /<EnvioLoteRPSRequest/); assert.ok(!/TesteEnvioLoteRPSRequest/.test(corpos[1]));
    assert.equal(p.retorno.chaveNfe?.codigoVerificacao, "AB12CD34"); assert.match(p.link || "", /notaprint\.aspx\?inscricao=12345678&nf=987&verificacao=AB12CD34/);
  } finally { m.mock.restore(); }
});

test("emitirRps: rejeição e queda de rede", async () => {
  let m = mock.method(axios, "post", async () => ({ status: 200, data: soap(ERRO) }));
  const r = await emitirRps({ cnpj: "65450627000190", rps, cred, ambiente: "producao" });
  assert.equal(r.ok, false); assert.equal(r.retorno.erros[0].codigo, "1305"); m.mock.restore();
  m = mock.method(axios, "post", async () => { throw new Error("socket hang up"); });
  const f = await emitirRps({ cnpj: "65450627000190", rps, cred, ambiente: "producao" });
  assert.equal(f.ok, false); assert.match(f.falhaDeRede || "", /socket hang up/); m.mock.restore();
});

test("cancelamento: pedido assinado e retorno", async () => {
  let corpo = "";
  const m = mock.method(axios, "post", async (_u: string, c: string) => { corpo = c; return { status: 200, data: soap('<RetornoCancelamentoNFe><Cabecalho><Sucesso>true</Sucesso></Cabecalho></RetornoCancelamentoNFe>') }; });
  try {
    const r = await cancelarNfe({ cnpj: "65450627000190", inscricaoMunicipal: "12345678", numeroNfe: "987", codigoVerificacao: "AB12CD34", cred });
    assert.equal(r.ok, true); assert.match(corpo, /<CancelamentoNFeRequest/); assert.match(r.pedidoXml, /<AssinaturaCancelamento>.+<\/AssinaturaCancelamento>/); assert.match(r.pedidoXml, /<Signature/);
  } finally { m.mock.restore(); }
});

const PAU: Empresa = { ...EMPRESA, regime: "nao_optante", emissor: "paulistana", inscricaoMunicipal: "12345678" };
const entrada = (o: Partial<EntradaEmissao> = {}, p: Partial<NonNullable<EntradaEmissao["paulistana"]>> = {}): EntradaEmissao => ({
  chaveIdempotencia: "a".repeat(24), tomador: { cpfCnpj: "21407072811", nome: "Mario" }, cTribNac: "", discriminacao: "Consulta", valor: 200, issRetido: false,
  paulistana: { codigoServico: "04030", aliquota: 2, tipoRetencao: "0", nbs: "123012100", cClassTrib: "200029", cIndOp: "030101", ...p }, ...o,
});

test("entrada: regras da Nota Paulistana", () => {
  assert.equal(validarEntrada(entrada(), PAU).codigoServico, "04030");
  assert.throws(() => validarEntrada(entrada(), { ...PAU, regime: "simples_me_epp" }), /só Lucro Presumido\/Real/);
  assert.throws(() => validarEntrada(entrada(), { ...PAU, inscricaoMunicipal: "" }), /inscrição municipal/);
  assert.throws(() => validarEntrada(entrada({}, { tipoRetencao: "3" }), PAU), /só se aplica a tomador pessoa jurídica/);
  assert.equal(validarEntrada(entrada({ tomador: { cpfCnpj: "36542025000164", nome: "Brq" } }, { tipoRetencao: "3" }), PAU).tipoRetencao, "3");
  assert.throws(() => validarEntrada(entrada({}, { aliquota: 9 }), PAU), /alíquota/);
  assert.throws(() => validarEntrada(entrada({}, { codigoServico: "123" }), PAU), /5 dígitos/);
  assert.throws(() => validarEntrada(entrada({}, { cClassTrib: "" }), PAU), /6 dígitos/);
});

test("retenção federal: consolidada em ValorCSLL e IRRF em ValorIR (nota de referência da Prefeitura)", () => {
  // Nota de referência: bruto 11.340,00 → IRRF 1,5% = 170,10; PIS+COFINS+CSLL retidos (4,65%) = 527,31
  const bruto = 11340;
  const ret = calcularRetencoes(bruto, "3");
  assert.equal(Math.round((ret.pis + ret.cofins + ret.csll) * 100) / 100, 527.31);
  assert.equal(calcularIrrf(bruto, 1.5), 170.1);
  assert.deepEqual(valoresRetencaoXml(ret), { pis: 0, cofins: 0, csll: 527.31 });
  const xml = montarXmlRps({ ...rps, tomador: { cpfCnpj: "36542025000164", nome: "Brq" }, retencoes: ret, irrf: 170.1, tipoRetencao: "3", valor: bruto, indFinal: 0 }, "SIG");
  assert.match(xml, /<ValorPIS>0\.00<\/ValorPIS><ValorCOFINS>0\.00<\/ValorCOFINS><ValorINSS>0\.00<\/ValorINSS><ValorIR>170\.10<\/ValorIR><ValorCSLL>527\.31<\/ValorCSLL>/);
  assert.match(xml, /<RetencaoPisCofins>3<\/RetencaoPisCofins>/);
});
