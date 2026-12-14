/**
 * Montagem da DPS no leiaute 1.01 da NFS-e Padrão Nacional.
 *
 * Observação importante: o esquema em produção na Sefin Nacional
 * (SefinNacional_1.6.0) é mais novo que o XSD v1.01 de 09/02/2026 — exige
 * <finNFSe> logo depois de <tpEmit> (descoberto pelo erro E1235).
 * <indDest>0</indDest> (destinatário = próprio tomador) logo antes de <serv> (E1235, dez/2026).
 * Esses dois campos dependem do esquema de cada ambiente: ver ESQUEMA_PADRAO e o ajuste automático em providers/nacional.
 *
 * Para um novo leiaute, crie `dps-X.YY.ts` com a mesma assinatura e registre
 * em `layouts/index.ts`; a empresa/município escolhe a versão.
 */
import { apenasDigitos, dec2, esc, textoLivre } from "../util";
import { blocosDoRegime } from "../regimes";
import type { AtvEvento, Ambiente, Empresa, ImovelNota, TomadorNota } from "../types";

export const NS_NFSE = "http://www.sped.fazenda.gov.br/nfse";
export const VERSAO_LEIAUTE = "1.01";
export const SERIE_PADRAO = "00001"; // faixa 00001–49999 = aplicativo próprio (Anexo I)
export const VER_APLIC = "NucleoNFSe-1.0";

/** Identificador de 45 posições: DPS + cLocEmi(7) + tipoInsc(1: 1=CPF, 2=CNPJ)
 * + inscrição(14) + série(5) + nDPS(15). */
export function montarIdDps(p: { cLocEmi: string; cnpj: string; serie: string | number; nDPS: number }): string {
  const doc = apenasDigitos(p.cnpj);
  const tipo = doc.length === 11 ? "1" : "2";
  return `DPS${apenasDigitos(p.cLocEmi).padStart(7, "0")}${tipo}${doc.padStart(14, "0")}${String(p.serie).padStart(5, "0")}${String(p.nDPS).padStart(15, "0")}`;
}

export interface ParametrosDps {
  ambiente: Ambiente;
  dhEmi: string;
  dCompet: string;
  empresa: Empresa;
  nDPS: number;
  serie?: string;
  incluirIM: boolean;
  cTribNac: string;
  cTribMun?: string;
  cLocPrestacao?: string;
  discriminacao: string;
  valor: number;
  issRetido: boolean;
  /** IRRF retido em R$ (só não optantes do Simples). */
  irrf?: number;
  tomador: Partial<TomadorNota>;
  /** Imóvel da operação (grupo IBSCBS/imovel; só com IBS/CBS ativo na empresa). */
  imovel?: ImovelNota;
  /** Emitir sem o grupo IBS/CBS (a Sefin aceita; mantém o NBS). */
  semIbsCbs?: boolean;
  /** Grupo Atividade/Evento (serviços do item 12). */
  atvEvento?: AtvEvento;
  /** Campos que só os esquemas mais novos da Sefin aceitam (a produção restrita já exige; a produção pode ainda recusar). */
  esquema?: EsquemaDps;
}

export interface EsquemaDps { finNFSe: boolean; indDest: boolean }
/** Esquema esperado por ambiente, até a Sefin informar o contrário (o sistema se adapta ao erro E1235 e memoriza). */
export const ESQUEMA_PADRAO: Record<Ambiente, EsquemaDps> = {
  homologacao: { finNFSe: true, indDest: true },
  producao: { finNFSe: false, indDest: false },
};

export function montarDpsXml(p: ParametrosDps): string {
  const e = p.empresa;
  const cnpj = apenasDigitos(e.cnpj);
  if (cnpj.length !== 14) throw new Error("CNPJ do prestador inválido.");
  const cLocEmi = apenasDigitos(e.codigoMunicipio);
  if (cLocEmi.length !== 7) throw new Error("Código IBGE do município emissor inválido.");
  const cTribNac = apenasDigitos(p.cTribNac);
  if (cTribNac.length !== 6) throw new Error("Código de tributação nacional deve ter 6 dígitos (ex.: 040101).");
  // "000" é só o sufixo "sem desdobro" da API de parâmetros; não é um código real.
  const mun = apenasDigitos(p.cTribMun);
  const cTribMun = mun === "000" ? "" : mun;
  if (cTribMun && cTribMun.length !== 3) throw new Error("O código complementar municipal deve ter 3 dígitos (ex.: 001).");
  const valor = Number(p.valor);
  if (!(valor > 0)) throw new Error("Valor do serviço inválido.");
  if (!Number.isInteger(p.nDPS) || p.nDPS < 1) throw new Error("Número da DPS inválido.");
  const serie = String(Number(p.serie ?? SERIE_PADRAO)); // XSD: ^0{0,4}\d{1,5}$ — sem zeros à esquerda no elemento
  const id = montarIdDps({ cLocEmi, cnpj, serie, nDPS: p.nDPS });

  const descricao = textoLivre(p.discriminacao, 1000);
  if (!descricao) throw new Error("A discriminação do serviço é obrigatória.");
  const { regTrib, trib } = blocosDoRegime(e, p.issRetido, p.irrf ?? 0);

  const tDoc = apenasDigitos(p.tomador.cpfCnpj);
  const tNome = textoLivre(p.tomador.nome, 150);
  const tFone = apenasDigitos(p.tomador.fone);
  const tEmail = String(p.tomador.email || "").trim();
  const temTomador = (tDoc.length === 11 || tDoc.length === 14) && tNome;
  const tag = tDoc.length === 14 ? "CNPJ" : "CPF";
  const tIM = apenasDigitos(p.tomador.inscricaoMunicipal);
  const tEnd = p.tomador.endereco;
  const endXml = tEnd && tEnd.codigoMunicipio.length === 7 && tEnd.cep.length === 8 && tEnd.logradouro && tEnd.bairro
    ? `<end><endNac><cMun>${tEnd.codigoMunicipio}</cMun><CEP>${tEnd.cep}</CEP></endNac><xLgr>${esc(tEnd.logradouro)}</xLgr><nro>${esc(tEnd.numero || "S/N")}</nro>${tEnd.complemento ? `<xCpl>${esc(tEnd.complemento)}</xCpl>` : ""}<xBairro>${esc(tEnd.bairro)}</xBairro></end>`
    : "";
  const toma = temTomador
    ? `<toma><${tag}>${tDoc}</${tag}>${tIM && tIM.length <= 15 ? `<IM>${tIM}</IM>` : ""}<xNome>${esc(tNome)}</xNome>${endXml}${tFone.length >= 6 && tFone.length <= 20 ? `<fone>${tFone}</fone>` : ""}${tEmail && tEmail.length <= 80 ? `<email>${esc(tEmail)}</email>` : ""}</toma>`
    : "";

  const im = apenasDigitos(e.inscricaoMunicipal);
  const ev = p.atvEvento;
  const evEnd = ev?.endereco;
  // NBS sai sempre que cadastrado; o grupo IBS/CBS só com a opção ligada e se a nota não for marcada "sem IBS/CBS" (ex.: terreno sem CIB).
  const ib = e.ibscbs?.ativo && !p.semIbsCbs ? e.ibscbs : undefined;
  const nbs = /^\d{9}$/.test(e.ibscbs?.nbs || "") ? e.ibscbs!.nbs : "";
  const im2 = p.imovel;
  const imovelXml = !ib || !im2 ? "" : `<imovel>${im2.cib ? `<cCIB>${esc(im2.cib)}</cCIB>` : `<end><CEP>${im2.cep}</CEP><xLgr>${esc(im2.logradouro)}</xLgr><nro>${esc(im2.numero)}</nro>${im2.complemento ? `<xCpl>${esc(im2.complemento)}</xCpl>` : ""}<xBairro>${esc(im2.bairro)}</xBairro></end>`}</imovel>`;
  // O grupo IBSCBS já carrega finNFSe e indDest (igual ao portal): nesse caso não se repetem no topo da DPS.
  const ibscbsXml = ib ? `<IBSCBS><finNFSe>0</finNFSe><indFinal>0</indFinal><cIndOp>${ib.cIndOp}</cIndOp><tpOper>${ib.tpOper}</tpOper><indDest>0</indDest>${imovelXml}<valores><trib><gIBSCBS><CST>${ib.cst}</CST><cClassTrib>${ib.cClassTrib}</cClassTrib></gIBSCBS></trib></valores></IBSCBS>` : "";
  const eventoXml = ev
    ? `<atvEvento><xNome>${esc(textoLivre(ev.nome, 255))}</xNome><dtIni>${ev.dtIni}</dtIni><dtFim>${ev.dtFim}</dtFim>${ev.idAtvEvt ? `<idAtvEvt>${esc(ev.idAtvEvt)}</idAtvEvt>` : evEnd ? `<end><CEP>${evEnd.cep}</CEP><xLgr>${esc(evEnd.logradouro)}</xLgr><nro>${esc(evEnd.numero || "S/N")}</nro>${evEnd.complemento ? `<xCpl>${esc(evEnd.complemento)}</xCpl>` : ""}<xBairro>${esc(evEnd.bairro)}</xBairro></end>` : ""}</atvEvento>`
    : "";
  return `<DPS xmlns="${NS_NFSE}" versao="${VERSAO_LEIAUTE}"><infDPS Id="${id}"><tpAmb>${p.ambiente === "producao" ? 1 : 2}</tpAmb><dhEmi>${p.dhEmi}</dhEmi><verAplic>${VER_APLIC}</verAplic><serie>${serie}</serie><nDPS>${p.nDPS}</nDPS><dCompet>${p.dCompet}</dCompet><tpEmit>1</tpEmit>${p.esquema?.finNFSe === false || ib ? "" : "<finNFSe>0</finNFSe>"}<cLocEmi>${cLocEmi}</cLocEmi><prest><CNPJ>${cnpj}</CNPJ>${p.incluirIM && im && im.length <= 15 ? `<IM>${im}</IM>` : ""}${regTrib}</prest>${toma}${p.esquema?.indDest === false || ib ? "" : "<indDest>0</indDest>"}<serv><locPrest><cLocPrestacao>${apenasDigitos(p.cLocPrestacao || cLocEmi)}</cLocPrestacao></locPrest><cServ><cTribNac>${cTribNac}</cTribNac>${cTribMun ? `<cTribMun>${cTribMun}</cTribMun>` : ""}<xDescServ>${esc(descricao)}</xDescServ>${nbs ? `<cNBS>${nbs}</cNBS>` : ""}</cServ>${eventoXml}</serv><valores><vServPrest><vServ>${dec2(valor)}</vServ></vServPrest>${trib}</valores>${ibscbsXml}</infDPS></DPS>`;
}

/**
 * Pedido de registro do evento de cancelamento (e101101).
 * Id = "PRE" + chave de acesso (50) + código do evento (101101) = 59 posições.
 * Assinatura obrigatória (Anexo II). cMotivo: 1 erro na emissão, 2 serviço
 * não prestado, 9 outros. xMotivo: 15 a 255 caracteres.
 */
export function montarPedidoCancelamentoXml(p: {
  ambiente: Ambiente;
  dhEvento: string;
  cnpjAutor: string;
  chaveAcesso: string;
  cMotivo: string | number;
  xMotivo: string;
}): string {
  const chave = apenasDigitos(p.chaveAcesso);
  if (chave.length !== 50) throw new Error("Chave de acesso da NFS-e inválida (precisa ter 50 dígitos).");
  const cnpj = apenasDigitos(p.cnpjAutor);
  if (cnpj.length !== 14) throw new Error("CNPJ do autor inválido.");
  if (!["1", "2", "9"].includes(String(p.cMotivo))) throw new Error("Justificativa de cancelamento inválida.");
  const motivo = textoLivre(p.xMotivo, 255);
  if (motivo.length < 15) throw new Error("Descreva o motivo do cancelamento com pelo menos 15 caracteres.");
  return `<pedRegEvento xmlns="${NS_NFSE}" versao="${VERSAO_LEIAUTE}"><infPedReg Id="PRE${chave}101101"><tpAmb>${p.ambiente === "producao" ? 1 : 2}</tpAmb><verAplic>${VER_APLIC}</verAplic><dhEvento>${p.dhEvento}</dhEvento><CNPJAutor>${cnpj}</CNPJAutor><chNFSe>${chave}</chNFSe><e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>${p.cMotivo}</cMotivo><xMotivo>${esc(motivo)}</xMotivo></e101101></infPedReg></pedRegEvento>`;
}
