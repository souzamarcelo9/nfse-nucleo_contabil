import test from "node:test";
import assert from "node:assert/strict";
import { extrairDadosDanfse, gerarDanfsePdf } from "../src/lib/nfse/danfse";

const chave = "35503082654506270001900000100000000000000037".padEnd(50, "1");
const xml = `<?xml version="1.0" encoding="UTF-8"?><NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"><infNFSe Id="NFS${chave}"><xLocEmi>São Paulo</xLocEmi><xLocPrestacao>São Paulo</xLocPrestacao><nNFSe>2</nNFSe><xTribNac>Serviços de consultoria</xTribNac><ambGer>2</ambGer><cStat>100</cStat><dhProc>2026-12-01T15:22:10-03:00</dhProc><emit><CNPJ>65450627000190</CNPJ><IM>12345678</IM><xNome>NÚCLEO ORGANIZAÇÃO CONTÁBIL LTDA</xNome><enderNac><xLgr>Rua Teste</xLgr><nro>10</nro><xBairro>Centro</xBairro><cMun>3550308</cMun><UF>SP</UF><CEP>01001000</CEP></enderNac><email>a@b.com</email></emit><valores><vBC>15.00</vBC><pAliqAplic>2.00</pAliqAplic><vISSQN>0.30</vISSQN><vLiq>15.00</vLiq></valores><DPS><infDPS Id="DPS1"><tpAmb>2</tpAmb><dhEmi>2026-12-01T15:22:00-03:00</dhEmi><serie>1</serie><nDPS>2</nDPS><dCompet>2026-12-01</dCompet><prest><regTrib><opSimpNac>3</opSimpNac></regTrib></prest><toma><CPF>21407072811</CPF><xNome>Mario Acca &amp; Filhos</xNome></toma><serv><cServ><cTribNac>171901</cTribNac><cTribMun>001</cTribMun><xDescServ>Teste Novo Emissor</xDescServ></cServ></serv><valores><vServPrest><vServ>15.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><pTotTribSN>6.00</pTotTribSN></totTrib></trib></valores></infDPS></DPS></infNFSe></NFSe>`;

test("extrai os dados do XML da NFS-e", () => {
  const d = extrairDadosDanfse(xml);
  assert.equal(d.chave, chave); assert.equal(d.numero, "2"); assert.equal(d.nDPS, "2");
  assert.equal(d.prestador.nome, "NÚCLEO ORGANIZAÇÃO CONTÁBIL LTDA"); assert.equal(d.tomador.nome, "Mario Acca & Filhos");
  assert.equal(d.servico.cTribMun, "001"); assert.equal(d.valorServico, 15); assert.equal(d.tributacao.valorIss, "0.30");
  assert.equal(d.ambiente, "homologacao"); assert.equal(d.competencia, "01/12/2026");
});
test("gera um PDF válido", async () => {
  const pdf = await gerarDanfsePdf(xml);
  assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF"); assert.ok(pdf.length > 2000);
  await import("node:fs").then((fs) => fs.writeFileSync("/tmp/danfse-teste.pdf", pdf));
});
test("recusa XML sem chave", async () => { await assert.rejects(() => gerarDanfsePdf("<NFSe/>")); });
