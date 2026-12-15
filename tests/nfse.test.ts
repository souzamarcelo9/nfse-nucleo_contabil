import { test } from "node:test";
import assert from "node:assert/strict";
import { SignedXml } from "xml-crypto";
import { certificadoDeTeste, EMPRESA } from "./helpers";
import { montarDpsXml, montarIdDps, montarPedidoCancelamentoXml } from "../src/lib/nfse/layouts/dps-1.01";
import { assinarDps, assinarPedidoEvento } from "../src/lib/nfse/providers/nacional/assinatura";
import { compactarXml, descompactarXml } from "../src/lib/nfse/providers/nacional/sefin";
import { normalizarErros, resumirErros } from "../src/lib/nfse/providers/nacional/erros";
import { SERVICOS, buscarServicos, restricaoServico, servicoPorCodigo } from "../src/lib/nfse/servicos";
import { validarCnpj, validarCpf, agoraSaoPaulo } from "../src/lib/nfse/util";

const params = {
  ambiente: "homologacao" as const, dhEmi: "2026-11-18T03:04:30-03:00", dCompet: "2026-11-18", empresa: EMPRESA,
  nDPS: 3, incluirIM: false, cTribNac: "171901", cTribMun: "001", discriminacao: "Teste Novo Emissor", valor: 15, issRetido: false,
  tomador: { cpfCnpj: "21407072811", nome: "Mario Acca" },
};

test("Id da DPS tem 45 posições e bate com o aceito pela Sefin", () => {
  const id = montarIdDps({ cLocEmi: "3550308", cnpj: "65450627000190", serie: "1", nDPS: 3 });
  assert.equal(id, "DPS355030826545062700019000001000000000000003");
  assert.equal(id.length, 45);
});

test("DPS é idêntica (campo a campo) à DPS aceita em produção restrita", () => {
  // XML aceito pela Sefin Nacional em 18/11/2026 (nota nº 1 da Núcleo), sem a assinatura e com o verAplic antigo.
  const aceito = '<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"><infDPS Id="DPS355030826545062700019000001000000000000003"><tpAmb>2</tpAmb><dhEmi>2026-11-18T03:04:30-03:00</dhEmi><verAplic>DoctorJADS-1.0</verAplic><serie>1</serie><nDPS>3</nDPS><dCompet>2026-11-18</dCompet><tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>3550308</cLocEmi><prest><CNPJ>65450627000190</CNPJ><regTrib><opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN><regEspTrib>0</regEspTrib></regTrib></prest><toma><CPF>21407072811</CPF><xNome>Mario Acca</xNome></toma><indDest>0</indDest><serv><locPrest><cLocPrestacao>3550308</cLocPrestacao></locPrest><cServ><cTribNac>171901</cTribNac><cTribMun>001</cTribMun><xDescServ>Teste Novo Emissor</xDescServ></cServ></serv><valores><vServPrest><vServ>15.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><pTotTribSN>6.00</pTotTribSN></totTrib></trib></valores></infDPS></DPS>';
  const gerado = montarDpsXml(params).replace("NucleoNFSe-1.0", "DoctorJADS-1.0");
  assert.equal(gerado, aceito);
});

test("IM só vai quando pedido; cTribMun 000 nunca vai; tomador é opcional", () => {
  assert.ok(!montarDpsXml(params).includes("<IM>"));
  assert.ok(montarDpsXml({ ...params, incluirIM: true }).includes("<IM>12345678</IM>"));
  assert.ok(!montarDpsXml({ ...params, cTribMun: "000" }).includes("cTribMun"));
  assert.ok(!montarDpsXml({ ...params, tomador: {} }).includes("<toma>"));
});

test("validações da DPS", () => {
  assert.throws(() => montarDpsXml({ ...params, cTribNac: "1719" }), /6 dígitos/);
  assert.throws(() => montarDpsXml({ ...params, cTribMun: "01" }), /3 dígitos/);
  assert.throws(() => montarDpsXml({ ...params, valor: 0 }), /Valor/);
  assert.throws(() => montarDpsXml({ ...params, discriminacao: "  " }), /discriminação/);
  assert.throws(() => montarDpsXml({ ...params, empresa: { ...EMPRESA, cnpj: "123" } }), /CNPJ/);
});

test("DPS com caracteres especiais escapa XML e remove quebras de linha", () => {
  const x = montarDpsXml({ ...params, discriminacao: "Consulta <A&B>\n\t\"x\"" });
  assert.ok(x.includes("Consulta &lt;A&amp;B&gt; &quot;x&quot;"));
  assert.ok(!/[\n\t]/.test(x));
});

for (const alg of ["sha1", "sha256"] as const) {
  test(`assinatura ${alg} da DPS é válida e fica fora do infDPS`, () => {
    const { keyPem, certPem } = certificadoDeTeste();
    const assinada = assinarDps(montarDpsXml(params), keyPem, certPem, alg);
    assert.ok(assinada.trim().endsWith("</Signature></DPS>"));
    assert.ok(assinada.indexOf("</infDPS>") < assinada.indexOf("<Signature"));
    const v = new SignedXml({ publicCert: certPem });
    v.loadSignature(assinada.match(/<Signature[\s\S]*<\/Signature>/)![0]);
    assert.equal(v.checkSignature(assinada), true);
  });
}

test("cancelamento: Id de 59 posições, assinatura válida, validações", () => {
  const chave = "35503082265450627000190000000000000126114648728137";
  const xml = montarPedidoCancelamentoXml({ ambiente: "homologacao", dhEvento: "2026-11-18T15:50:00-03:00", cnpjAutor: "65450627000190", chaveAcesso: chave, cMotivo: 1, xMotivo: "Erro na emissão da nota fiscal" });
  assert.equal(xml.match(/infPedReg Id="([^"]+)"/)![1].length, 59);
  const { keyPem, certPem } = certificadoDeTeste();
  const assinado = assinarPedidoEvento(xml, keyPem, certPem, "sha1");
  const v = new SignedXml({ publicCert: certPem });
  v.loadSignature(assinado.match(/<Signature[\s\S]*<\/Signature>/)![0]);
  assert.equal(v.checkSignature(assinado), true);
  assert.throws(() => montarPedidoCancelamentoXml({ ambiente: "homologacao", dhEvento: "x", cnpjAutor: "65450627000190", chaveAcesso: chave, cMotivo: 1, xMotivo: "curto" }), /15 caracteres/);
  assert.throws(() => montarPedidoCancelamentoXml({ ambiente: "homologacao", dhEvento: "x", cnpjAutor: "65450627000190", chaveAcesso: "123", cMotivo: 1, xMotivo: "motivo suficientemente longo" }), /50 dígitos/);
});

test("compactação UTF-8 com declaração (evita E1229) e ida e volta", () => {
  const b64 = compactarXml("<a>ação</a>");
  const txt = descompactarXml(b64);
  assert.ok(txt.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(txt.includes("ação"));
});

test("erros da Sefin: chaves em PascalCase e formatos variados", () => {
  const e = normalizarErros([{ Codigo: "E0312", Descricao: "não administrado", Complemento: "x" }]);
  assert.deepEqual(e[0], { codigo: "E0312", descricao: "não administrado", complemento: "x" });
  assert.match(resumirErros([{ Codigo: "E1229", Descricao: "UTF-8" }], 400), /E1229 — UTF-8/);
  assert.match(resumirErros([], 500), /HTTP 500/);
});

test("catálogo nacional: 337 códigos, 6 dígitos, busca por código e texto", () => {
  assert.equal(SERVICOS.length, 337);
  assert.ok(SERVICOS.every((s) => /^\d{6}$/.test(s.c)));
  assert.equal(new Set(SERVICOS.map((s) => s.c)).size, 337);
  assert.equal(servicoPorCodigo("171901")?.d.startsWith("Contabilidade"), true);
  assert.equal(buscarServicos("17.19")[0].c, "171901");
  assert.equal(buscarServicos("psicologia")[0].c, "041601");
  assert.ok(buscarServicos("medicina").some((s) => s.c === "040101"));
  assert.equal(restricaoServico(servicoPorCodigo("171901")!), null);
  assert.equal(SERVICOS.filter((s) => restricaoServico(s)).length, 14); // 13 de obra + 99.01.01 (eventos agora são suportados)
});

test("CPF/CNPJ e horário de São Paulo", () => {
  assert.equal(validarCnpj("65.450.627/0001-90"), true);
  assert.equal(validarCnpj("11.111.111/1111-11"), false);
  assert.equal(validarCpf("214.070.728-11"), true);
  const { dhEmi, data } = agoraSaoPaulo(new Date("2026-11-18T06:05:00Z"), 60);
  assert.equal(dhEmi, "2026-11-18T03:04:00-03:00");
  assert.equal(data, "2026-11-18");
});

test("não optante com IRRF retido: tribFed com vRetIRRF e PIS/COFINS/CSLL não retidos, na ordem do XSD", () => {
  const emp = { ...EMPRESA, regime: "nao_optante" as const };
  const sem = montarDpsXml({ ...params, empresa: emp, cTribNac: "100501", cTribMun: "", valor: 1125 });
  assert.ok(!sem.includes("vRetIRRF"));
  const com = montarDpsXml({ ...params, empresa: emp, cTribNac: "100501", cTribMun: "", valor: 1125, irrf: 16.88, tomador: { cpfCnpj: "18092044000154", nome: "ENCORE EMPREENDIMENTOS IMOBILIARIOS LTDA" } });
  assert.match(com, /<\/tribMun><tribFed><piscofins><CST>01<\/CST><pAliqPis>0\.65<\/pAliqPis><pAliqCofins>3\.00<\/pAliqCofins><tpRetPisCofins>0<\/tpRetPisCofins><\/piscofins><vRetIRRF>16\.88<\/vRetIRRF><\/tribFed><totTrib><pTotTrib>/);
  // Simples não leva IRRF
  assert.ok(!montarDpsXml({ ...params, irrf: 16.88 }).includes("vRetIRRF"));
});

test("municípios: Sinop cadastrado; qualquer IBGE válido cai no padrão nacional; IBGE inválido é recusado", async () => {
  const { municipioPorIbge, ibgeValido } = await import("../src/lib/nfse/municipios");
  assert.equal(municipioPorIbge("5107909").nome, "Sinop");
  assert.ok(ibgeValido("3550308") && ibgeValido("5107909") && ibgeValido("3304557") && ibgeValido("4106902"));
  assert.ok(!ibgeValido("5107900") && !ibgeValido("123") && !ibgeValido("9999999"));
  assert.equal(municipioPorIbge("4106902").provedor, "nacional"); // Curitiba: sem cadastro próprio
  assert.throws(() => municipioPorIbge("4106900"), /inválido/);
});

test("Syara (não optante, imobiliária): DPS idêntica, do <serv> ao fim, à nota autorizada pelo portal nacional (03/12/2026)", () => {
  const emp = { ...EMPRESA, cnpj: "27204412000108", codigoMunicipio: "5107909", regime: "nao_optante" as const, pTotTribFed: 11.33, pTotTribEst: 0, pTotTribMun: 4,
    ibscbs: { ativo: true, nbs: "110012100", cst: "200", cClassTrib: "200046", cIndOp: "020301", tpOper: "1" } };
  const x = montarDpsXml({
    ambiente: "producao", dhEmi: "2026-12-03T17:09:03-03:00", dCompet: "2026-12-03", empresa: emp, nDPS: 4, serie: "70000", incluirIM: false,
    cTribNac: "100501", cTribMun: "", discriminacao: "comissao referente a venda de uma casa", valor: 5000, issRetido: true, irrf: 75,
    tomador: { cpfCnpj: "79119855000196", nome: "EXPAND EMPREENDIMENTOS IMOBILIARIOS LTDA" },
    imovel: { cep: "78558782", logradouro: "PROJETADA H", numero: "4929", bairro: "JARDIM ORIENTE" },
    esquema: { finNFSe: false, indDest: false },
  });
  const ref = '<serv><locPrest><cLocPrestacao>5107909</cLocPrestacao></locPrest><cServ><cTribNac>100501</cTribNac><xDescServ>comissao referente a venda de uma casa</xDescServ><cNBS>110012100</cNBS></cServ></serv><valores><vServPrest><vServ>5000.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>2</tpRetISSQN></tribMun><tribFed><piscofins><CST>01</CST><pAliqPis>0.65</pAliqPis><pAliqCofins>3.00</pAliqCofins><tpRetPisCofins>0</tpRetPisCofins></piscofins><vRetIRRF>75.00</vRetIRRF></tribFed><totTrib><pTotTrib><pTotTribFed>11.33</pTotTribFed><pTotTribEst>0.00</pTotTribEst><pTotTribMun>4.00</pTotTribMun></pTotTrib></totTrib></trib></valores><IBSCBS><finNFSe>0</finNFSe><indFinal>0</indFinal><cIndOp>020301</cIndOp><tpOper>1</tpOper><indDest>0</indDest><imovel><end><CEP>78558782</CEP><xLgr>PROJETADA H</xLgr><nro>4929</nro><xBairro>JARDIM ORIENTE</xBairro></end></imovel><valores><trib><gIBSCBS><CST>200</CST><cClassTrib>200046</cClassTrib></gIBSCBS></trib></valores></IBSCBS></infDPS></DPS>';
  assert.equal(x.slice(x.indexOf("<serv>")), ref);
  // com CIB no lugar do endereço
  assert.match(montarDpsXml({ ...{ ambiente: "producao" as const, dhEmi: "2026-12-03T17:09:03-03:00", dCompet: "2026-12-03", empresa: emp, nDPS: 4, incluirIM: false, cTribNac: "100501", cTribMun: "", discriminacao: "x", valor: 5000, issRetido: false, tomador: {}, imovel: { cib: "24881490", cep: "", logradouro: "", numero: "", bairro: "" } } }), /<imovel><cCIB>24881490<\/cCIB><\/imovel>/);
});

test("IBS/CBS: normalização da configuração e do imóvel", async () => {
  const { normalizarConfigIbsCbs, normalizarImovel, IBSCBS_IMOBILIARIA } = await import("../src/lib/nfse/imovel");
  assert.deepEqual(normalizarConfigIbsCbs(IBSCBS_IMOBILIARIA), IBSCBS_IMOBILIARIA);
  assert.equal(normalizarConfigIbsCbs({ ativo: false, nbs: "x" }).ativo, false);
  assert.throws(() => normalizarConfigIbsCbs({ ativo: true, nbs: "123", cst: "200", cClassTrib: "200046", cIndOp: "020301" }), /NBS/);
  assert.equal(normalizarImovel({}), undefined);
  assert.throws(() => normalizarImovel({ cep: "78558782" }), /logradouro/);
  assert.throws(() => normalizarImovel({ cib: "123" }), /8 caracteres/);
  assert.equal(normalizarImovel({ cib: "24881490" })!.cib, "24881490");
});

test("IBS/CBS: indicador 02xxxx (imóvel) exige o grupo do imóvel", async () => {
  const { exigeImovel } = await import("../src/lib/nfse/imovel");
  assert.ok(exigeImovel({ ativo: true, cIndOp: "020301" }));
  assert.ok(!exigeImovel({ ativo: true, cIndOp: "030101" }));
  assert.ok(!exigeImovel({ ativo: false, cIndOp: "020301" }));
  assert.ok(!exigeImovel(undefined));
});

test("NBS independente do IBS/CBS: nota da Syara sem grupo IBS/CBS (terreno sem CIB), como a nº 12 do portal", async () => {
  const { exigeImovel, normalizarConfigIbsCbs, IBSCBS_IMOBILIARIA } = await import("../src/lib/nfse/imovel");
  const base = { ambiente: "producao" as const, dhEmi: "2026-12-11T18:21:23-03:00", dCompet: "2026-12-11", nDPS: 25, serie: "70000", incluirIM: false, cTribNac: "100501", cTribMun: "",
    discriminacao: "Comissão referente à venda do terreno", valor: 6300, issRetido: false, irrf: 94.5, tomador: { cpfCnpj: "64963402000174", nome: "INCORPORADORA MF PARQUE NORTE SPE LTDA" }, esquema: { finNFSe: false, indDest: false } };
  const emp = { ...EMPRESA, regime: "nao_optante" as const, ibscbs: { ...IBSCBS_IMOBILIARIA } };
  // 1) IBS/CBS desligado, NBS cadastrado: só o cNBS
  const soNbs = montarDpsXml({ ...base, empresa: { ...emp, ibscbs: { ...IBSCBS_IMOBILIARIA, ativo: false } } });
  assert.match(soNbs, /<xDescServ>[^<]*<\/xDescServ><cNBS>110012100<\/cNBS><\/cServ>/); assert.ok(!soNbs.includes("<IBSCBS>"));
  // 2) IBS/CBS ligado, mas a nota marcada "sem IBS/CBS": idem
  const sem = montarDpsXml({ ...base, empresa: emp, semIbsCbs: true });
  assert.match(sem, /<cNBS>110012100<\/cNBS>/); assert.ok(!sem.includes("<IBSCBS>") && !sem.includes("<cIndOp>"));
  assert.match(sem, /<vRetIRRF>94\.50<\/vRetIRRF>/);
  // 3) sem a marca e com imóvel: grupo completo
  assert.match(montarDpsXml({ ...base, empresa: emp, imovel: { cib: "24881490", cep: "", logradouro: "", numero: "", bairro: "" } }), /<IBSCBS>.*<cCIB>24881490<\/cCIB>/);
  // imóvel só é exigido quando o IBS/CBS vai na nota
  assert.ok(exigeImovel(emp.ibscbs) && !exigeImovel(emp.ibscbs, true) && !exigeImovel({ ...emp.ibscbs, ativo: false }));
  // configuração com IBS/CBS desligado preserva o NBS
  assert.equal(normalizarConfigIbsCbs({ ativo: false, nbs: "110012100" }).nbs, "110012100");
  assert.throws(() => normalizarConfigIbsCbs({ ativo: false, nbs: "123" }), /NBS/);
});

test("retenções padrão do cliente: normalização", async () => {
  const { normalizarRetencoesCliente } = await import("../src/lib/nfse/retencoes-cliente");
  assert.equal(normalizarRetencoesCliente(null), null);
  assert.equal(normalizarRetencoesCliente({ issRetido: false, irrfPerc: "", tipoRetencao: "" }), null);
  assert.deepEqual(normalizarRetencoesCliente({ issRetido: true, irrfPerc: "1,5", tipoRetencao: "" }), { issRetido: true, irrfPerc: 1.5, tipoRetencao: null });
  assert.deepEqual(normalizarRetencoesCliente({ issRetido: false, irrfPerc: 0, tipoRetencao: "3" }), { issRetido: false, irrfPerc: 0, tipoRetencao: "3" }); // 0 = este cliente não retém IRRF
  assert.throws(() => normalizarRetencoesCliente({ irrfPerc: "20" }), /IRRF/);
  assert.throws(() => normalizarRetencoesCliente({ tipoRetencao: "99" }), /inválido/);
});
