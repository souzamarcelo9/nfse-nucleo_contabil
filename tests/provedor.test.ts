import { test, mock } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { certificadoDeTeste, EMPRESA } from "./helpers";
import { provedorNacional } from "../src/lib/nfse/providers/nacional";
import { compactarXml, descompactarXml } from "../src/lib/nfse/providers/nacional/sefin";

const { keyPem, certPem } = certificadoDeTeste();
const cred = { keyPem, certPem };
const entrada = {
  chaveIdempotencia: "x", tomador: { cpfCnpj: "21407072811", nome: "Mario Acca" }, cTribNac: "171901", cTribMun: "001",
  discriminacao: "Teste", valor: 15, issRetido: false,
};
const numero = { nDPS: 3, serie: "00001", reaproveitada: false };
const NFSE = '<NFSe><infNFSe><nNFSe>1</nNFSe><cStat>100</cStat></infNFSe></NFSe>';
const nfseDe = (valor: string, doc = "21407072811") => `<NFSe><infNFSe Id="NFS${"2".repeat(50)}"><nNFSe>7</nNFSe><cStat>100</cStat><valores><vLiq>${valor}</vLiq></valores><DPS><infDPS><dCompet>2026-12-01</dCompet><toma><CPF>${doc}</CPF><xNome>X</xNome></toma><serv><cServ><cTribNac>171901</cTribNac><cTribMun>001</cTribMun><xDescServ>Teste</xDescServ></cServ></serv><valores><vServPrest><vServ>${valor}</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>`;
const ok201 = { status: 201, data: { idDps: "DPS1", chaveAcesso: "1".repeat(50), nfseXmlGZipB64: compactarXml(NFSE), alertas: [] } };
const rej = (codigo: string) => ({ status: 400, data: { erros: [{ Codigo: codigo, Descricao: "x" }] } });

function simular(respostas: any[]) {
  const corpos: string[] = [];
  const m = mock.method(axios, "request", async (cfg: any) => {
    corpos.push(cfg.data ? descompactarXml(cfg.data.dpsXmlGZipB64 || cfg.data.pedidoRegistroEventoXmlGZipB64) : "");
    const r = respostas.shift();
    if (r instanceof Error) throw r;
    return r;
  });
  return { m, corpos };
}

test("emissão aceita de primeira, sem IM e com SHA-1", async () => {
  const { m } = simular([ok201]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, true); assert.equal(r.algoritmoUsado, "sha1"); assert.equal(r.enviouIM, false);
  assert.equal(m.mock.callCount(), 1); m.mock.restore();
});

test("E0116 (município exige IM) reenvia com IM e aprende", async () => {
  const { m, corpos } = simular([rej("E0116"), ok201]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, true); assert.equal(r.enviouIM, true);
  assert.ok(!corpos[0].includes("<IM>") && corpos[1].includes("<IM>12345678</IM>")); m.mock.restore();
});

test("E0120 (IM não deve ser informada) reenvia sem IM", async () => {
  const { m, corpos } = simular([rej("E0120"), ok201]);
  const r = await provedorNacional.emitir({ empresa: { ...EMPRESA, nfseEnviaIM: true }, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, true); assert.equal(r.enviouIM, false);
  assert.ok(corpos[0].includes("<IM>") && !corpos[1].includes("<IM>")); m.mock.restore();
});

test("E0714 (assinatura) tenta o outro algoritmo", async () => {
  const { m, corpos } = simular([rej("E0714"), ok201]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, true); assert.equal(r.algoritmoUsado, "sha256");
  assert.ok(corpos[0].includes("rsa-sha1") && corpos[1].includes("rsa-sha256")); m.mock.restore();
});

test("rejeição de negócio (E0312) devolve erros e resumo, sem insistir", async () => {
  const { m } = simular([rej("E0312")]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "E0312"); assert.match(r.resumo, /E0312/);
  assert.equal(m.mock.callCount(), 1); m.mock.restore();
});

test("falha de rede é distinguida de rejeição", async () => {
  const { m } = simular([new Error("connect ECONNRESET")]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, false); assert.ok(r.falhaDeRede); assert.match(r.resumo, /não há risco de nota duplicada/); m.mock.restore();
});

test("reenvio: se a DPS já virou NFS-e, recupera sem enviar de novo", async () => {
  const { m } = simular([
    { status: 200, data: { chaveAcesso: "2".repeat(50) } },
    { status: 200, data: { nfseXmlGZipB64: compactarXml(nfseDe("15.00")) } },
  ]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero: { ...numero, reaproveitada: true } });
  assert.equal(r.ok, true); assert.equal(r.chaveAcesso, "2".repeat(50)); assert.equal(m.mock.callCount(), 2); m.mock.restore();
});

test("reenvio: NFS-e de OUTRO sistema com a mesma série/número NÃO é adotada (E0014 volta ao chamador)", async () => {
  const { m } = simular([
    { status: 200, data: { chaveAcesso: "2".repeat(50) } },
    { status: 200, data: { nfseXmlGZipB64: compactarXml(nfseDe("99.00", "00000000191")) } },
    rej("E0014"),
  ]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero: { ...numero, reaproveitada: true } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "E0014"); m.mock.restore();
});

test("cancelamento aceito e rejeitado", async () => {
  const chave = "35503082265450627000190000000000000126114648728137";
  const base = { empresa: EMPRESA, cred, ambiente: "homologacao" as const, chaveAcesso: chave, cMotivo: "1", xMotivo: "Erro na emissão da nota" };
  let s = simular([{ status: 201, data: { eventoXmlGZipB64: compactarXml("<evento/>") } }]);
  let r = await provedorNacional.cancelar(base);
  assert.equal(r.ok, true); assert.match(r.pedidoXml, /<Signature/); s.m.mock.restore();
  s = simular([rej("E0822")]);
  r = await provedorNacional.cancelar(base);
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "E0822"); s.m.mock.restore();
});

const rejXml = (msg: string) => ({ status: 400, data: { erros: [{ Codigo: "E1235", Descricao: "Falha no esquema XML do DF-e.", Complemento: msg }] } });

test("E1235: Sefin no esquema antigo — remove finNFSe/indDest e reenvia", async () => {
  const { m, corpos } = simular([rejXml("The element 'infDPS' has invalid child element 'finNFSe'. List of possible elements expected: 'cMotivoEmisTI, chNFSeRej, cLocEmi'"), ok201]);
  const r = await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.equal(r.ok, true); assert.deepEqual(r.esquemaUsado, { finNFSe: false, indDest: false });
  assert.match(corpos[0], /<finNFSe>0<\/finNFSe>/); assert.match(corpos[0], /<indDest>0<\/indDest>/);
  assert.doesNotMatch(corpos[corpos.length - 1], /finNFSe|indDest/); m.mock.restore();
});

test("E1235: esquema novo — 'indDest' esperado antes de 'serv' liga o campo", async () => {
  const { m, corpos } = simular([rejXml("The element 'infDPS' has invalid child element 'serv'. List of possible elements expected: 'indDest'"), ok201]);
  const r = await provedorNacional.emitir({ empresa: { ...EMPRESA, nfseEsquema: { producao: { finNFSe: true, indDest: false } } }, cred, entrada, ambiente: "producao", numero });
  assert.equal(r.ok, true); assert.deepEqual(r.esquemaUsado, { finNFSe: true, indDest: true });
  assert.doesNotMatch(corpos[0], /indDest/); assert.match(corpos[corpos.length - 1], /<indDest>0<\/indDest>/); m.mock.restore();
});

test("esquema padrão: produção restrita envia finNFSe+indDest; produção (esquema antigo) não", async () => {
  let s = simular([ok201]);
  await provedorNacional.emitir({ empresa: EMPRESA, cred, entrada, ambiente: "homologacao", numero });
  assert.match(s.corpos[0], /<finNFSe>/); assert.match(s.corpos[0], /<indDest>/); s.m.mock.restore();
  s = simular([ok201]);
  await provedorNacional.emitir({ empresa: { ...EMPRESA, ambiente: "producao" }, cred, entrada, ambiente: "producao", numero });
  assert.doesNotMatch(s.corpos[0], /finNFSe|indDest/); s.m.mock.restore();
});
