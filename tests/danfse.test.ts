import test from "node:test";
import assert from "node:assert/strict";
import { extrairDadosDanfse, gerarDanfsePdf } from "../src/lib/nfse/danfse";
import { formatarMoeda } from "../src/lib/nfse/util";

const chave = "35503082654506270001900000100000000000000037".padEnd(50, "1");
const xml = `<?xml version="1.0" encoding="UTF-8"?><NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"><infNFSe Id="NFS${chave}"><xLocEmi>São Paulo</xLocEmi><xLocPrestacao>São Paulo</xLocPrestacao><nNFSe>2</nNFSe><xTribNac>Serviços de consultoria</xTribNac><ambGer>2</ambGer><cStat>100</cStat><dhProc>2026-12-01T15:22:10-03:00</dhProc><emit><CNPJ>65450627000190</CNPJ><IM>12345678</IM><xNome>NÚCLEO ORGANIZAÇÃO CONTÁBIL LTDA</xNome><enderNac><xLgr>Rua Teste</xLgr><nro>10</nro><xBairro>Centro</xBairro><cMun>3550308</cMun><UF>SP</UF><CEP>01001000</CEP></enderNac><email>a@b.com</email></emit><valores><vBC>15.00</vBC><pAliqAplic>2.00</pAliqAplic><vISSQN>0.30</vISSQN><vLiq>15.00</vLiq></valores><DPS><infDPS Id="DPS1"><tpAmb>2</tpAmb><dhEmi>2026-12-01T15:22:00-03:00</dhEmi><serie>1</serie><nDPS>2</nDPS><dCompet>2026-12-01</dCompet><prest><regTrib><opSimpNac>3</opSimpNac></regTrib></prest><toma><CPF>21407072811</CPF><xNome>Mario Acca &amp; Filhos</xNome></toma><serv><cServ><cTribNac>171901</cTribNac><cTribMun>001</cTribMun><xDescServ>Teste Novo Emissor</xDescServ></cServ></serv><valores><vServPrest><vServ>15.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><pTotTribSN>6.00</pTotTribSN></totTrib></trib></valores></infDPS></DPS></infNFSe></NFSe>`;

test("extrai os dados do XML da NFS-e", () => {
  const d = extrairDadosDanfse(xml);
  assert.equal(d.chave, chave); assert.equal(d.numero, "2"); assert.equal(d.nDPS, "2");
  assert.equal(d.prestador.nome, "NÚCLEO ORGANIZAÇÃO CONTÁBIL LTDA"); assert.equal(d.tomador?.nome, "Mario Acca & Filhos");
  assert.match(d.servico.codigo, /^17\.19\.01 \/ 001$/); assert.equal(d.total.servico, formatarMoeda(15)); assert.equal(d.iss.apurado, formatarMoeda(0.3));
  assert.equal(d.tpAmb, "2"); assert.equal(d.competencia, "01/12/2026"); assert.equal(d.ibscbs, null);
});
test("gera um PDF válido", async () => {
  const pdf = await gerarDanfsePdf(xml);
  assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF"); assert.ok(pdf.length > 2000);
  await import("node:fs").then((fs) => fs.writeFileSync("/tmp/danfse-teste.pdf", pdf));
});
test("recusa XML sem chave", async () => { await assert.rejects(() => gerarDanfsePdf("<NFSe/>")); });

import fs from "node:fs";
import { lerNfse } from "../src/lib/nfse/xml/ler-nfse";
const real = fs.readFileSync(new URL("./fixtures/nfse-simples-real.xml", import.meta.url), "utf8");

test("XML real da Sefin (Simples): gera PDF e lê os campos", async () => {
  const pdf = await gerarDanfsePdf(real);
  assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF");
  const r = lerNfse(real);
  assert.equal(r.chave, "35503082265450627000190000000000000226129263243933"); assert.equal(r.numero, "2");
  assert.equal(r.prestador.cnpj, "65450627000190"); assert.equal(r.tomador.doc, "09954396721");
  assert.equal(r.servico.cTribNac, "171901"); assert.equal(r.valorServico, 10); assert.equal(r.valorLiquido, 10);
  assert.equal(r.ambiente, "homologacao"); assert.equal(r.ibscbs, null); assert.equal(r.pTotTribSN, 6);
});
test("lê o grupo IBSCBS quando a NFS-e o traz", () => {
  const comIbs = real.replace("<valores><vLiq>10.00</vLiq></valores>", "<valores><vBC>10.00</vBC><pAliqAplic>2.00</pAliqAplic><vISSQN>0.20</vISSQN><vLiq>10.00</vLiq><IBSCBS><vBC>10.00</vBC><gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>0.01</vIBSUF></gIBSUF><gIBSMun><pIBSMun>0.00</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><gCBS><pCBS>0.90</pCBS><vCBS>0.09</vCBS></gCBS></IBSCBS></valores>");
  const r = lerNfse(comIbs);
  assert.equal(r.iss.valor, 0.2); assert.equal(r.iss.aliquota, 2);
  assert.ok(r.ibscbs); assert.equal(r.ibscbs!.vCBS, 0.09); assert.equal(r.ibscbs!.vIBS, 0.01); assert.equal(r.ibscbs!.pCBS, 0.9);
});
test("recusa arquivo que não é NFS-e", () => { assert.throws(() => lerNfse("<a/>")); });

test("DANFSe no leiaute da NT 008: textos, formatações e blocos condicionais", async () => {
  const d = extrairDadosDanfse(real);
  assert.equal(d.prestador.ibgeCep, "35.50308 / 04008-011".replace("04008-011", "4008011")); // CEP de 7 dígitos fica como veio
  assert.equal(d.prestador.fone, "(11) 7629-3967"); assert.equal(d.prestador.simples, "Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)");
  assert.match(d.prestador.regime, /Simples Nacional$/); assert.equal(d.destinatarioProprio, true); assert.equal(d.intermediario, null);
  assert.equal(d.finalidade, "NFS-e regular"); assert.equal(d.situacao, "NFS-e Gerada"); assert.equal(d.federal.descPc, "0 - PIS/COFINS/CSLL Não Retidos");
  assert.equal(d.municipioEmissor, "São Paulo - SP"); assert.equal(d.emissaoNfse, "01/12/2026 15:23:36");
  const pdf = await gerarDanfsePdf(real, { cancelada: true });
  assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF");
});
test("DANFSe: bloco IBS/CBS só aparece quando a NFS-e traz o grupo, com os campos da norma", () => {
  const com = real.replace("<valores><vLiq>10.00</vLiq></valores>", "<valores><vBC>400.00</vBC><vLiq>400.00</vLiq><IBSCBS><valores><vBC>400.00</vBC><uf><pIBSUF>0.10</pIBSUF><pAliqEfetUF>0.07</pAliqEfetUF></uf><fed><pCBS>0.90</pCBS><pAliqEfetCBS>0.63</pAliqEfetCBS></fed></valores><totCIBS><gIBS><vIBSUF>0.28</vIBSUF><vIBSMun>0.00</vIBSMun><vIBSTot>0.28</vIBSTot></gIBS><gCBS><vCBS>2.52</vCBS></gCBS></totCIBS><CST>200</CST><cClassTrib>200052</cClassTrib></IBSCBS></valores>");
  const d = extrairDadosDanfse(com);
  assert.ok(d.ibscbs); assert.equal(d.ibscbs![0], "200 / 200052"); assert.equal(d.ibscbs![5], "0,10 % / -"); assert.equal(d.ibscbs![13], formatarMoeda(2.52));
  assert.equal(d.total.ibscbs, formatarMoeda(2.8));
});
