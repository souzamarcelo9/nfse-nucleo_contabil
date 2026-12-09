import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPRESA } from "./helpers";
import { montarDpsXml } from "../src/lib/nfse/layouts/dps-1.01";
import { eventoObrigatorio, eventoPermitido, municipioDoEvento, normalizarEvento } from "../src/lib/nfse/evento";
import { restricaoServico, servicoPorCodigo } from "../src/lib/nfse/servicos";
import type { AtvEvento } from "../src/lib/nfse/types";

const END = { cep: "01310-100", logradouro: "Avenida Paulista & Cia", numero: "1000", complemento: "Salão 2", bairro: "Bela Vista", municipio: "São Paulo", uf: "SP", codigoMunicipio: "3550308" };
const EV: Partial<AtvEvento> = { nome: "Festa de Fim de Ano", dtIni: "2026-12-20", dtFim: "2026-12-21", endereco: END };
const base = { ambiente: "producao" as const, dhEmi: "2026-12-09T10:00:00-03:00", dCompet: "2026-12-09", nDPS: 5, incluirIM: false, cTribNac: "121701", cTribMun: "", discriminacao: "Animação", valor: 1200, issRetido: false, empresa: EMPRESA, tomador: { cpfCnpj: "21407072811", nome: "Mario" } };

test("serviços do item 12 deixam de ser bloqueados e exigem o grupo; obra e 99.01.01 continuam bloqueados", () => {
  const s = servicoPorCodigo("121701")!;
  assert.equal(restricaoServico(s), null); assert.ok(eventoObrigatorio(s));
  assert.ok(!eventoObrigatorio(servicoPorCodigo("040101"))); assert.ok(!eventoPermitido(servicoPorCodigo("040101")));
  assert.ok(restricaoServico(servicoPorCodigo("990101")!));
  assert.ok(eventoPermitido({ c: "990101", it: 99, g: null }));
});

test("normalizarEvento valida nome, datas e local", () => {
  const n = normalizarEvento(EV);
  assert.equal(n.endereco?.cep, "01310100"); assert.equal(municipioDoEvento(n), "3550308");
  assert.throws(() => normalizarEvento({ ...EV, nome: " " }), /nome do evento/);
  assert.throws(() => normalizarEvento({ ...EV, dtIni: "" }), /data de início/);
  assert.throws(() => normalizarEvento({ ...EV, dtIni: "2026-12-22" }), /anterior/);
  assert.throws(() => normalizarEvento({ ...EV, endereco: undefined }), /local do evento/);
  assert.throws(() => normalizarEvento({ ...EV, endereco: { ...END, codigoMunicipio: "" } }), /IBGE/);
  const c = normalizarEvento({ ...EV, endereco: undefined, idAtvEvt: "EVT-123" });
  assert.equal(c.idAtvEvt, "EVT-123"); assert.equal(c.endereco, undefined);
});

test("DPS: <atvEvento> depois de <cServ>, com endereço (escape, S/N, sem xCpl vazio) ou código", () => {
  const e = normalizarEvento(EV);
  const x = montarDpsXml({ ...base, atvEvento: e, cLocPrestacao: municipioDoEvento(e) });
  assert.match(x, /<\/cServ><atvEvento><xNome>Festa de Fim de Ano<\/xNome><dtIni>2026-12-20<\/dtIni><dtFim>2026-12-21<\/dtFim><end><CEP>01310100<\/CEP><xLgr>Avenida Paulista &amp; Cia<\/xLgr><nro>1000<\/nro><xCpl>Salão 2<\/xCpl><xBairro>Bela Vista<\/xBairro><\/end><\/atvEvento><\/serv>/);
  assert.match(x, /<cLocPrestacao>3550308<\/cLocPrestacao>/);
  const sn = montarDpsXml({ ...base, atvEvento: normalizarEvento({ ...EV, endereco: { ...END, numero: "", complemento: "" } }) });
  assert.match(sn, /<nro>S\/N<\/nro><xBairro>/); assert.ok(!sn.includes("<xCpl>"));
  const c = montarDpsXml({ ...base, atvEvento: normalizarEvento({ ...EV, endereco: undefined, idAtvEvt: "EVT-123" }) });
  assert.match(c, /<dtFim>2026-12-21<\/dtFim><idAtvEvt>EVT-123<\/idAtvEvt><\/atvEvento>/); assert.ok(!c.includes("<end><CEP>"));
  assert.ok(!montarDpsXml(base).includes("atvEvento"));
});
