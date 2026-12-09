/**
 * Nota Fiscal Paulistana (webservice da Prefeitura de São Paulo) — layout 2 (Reforma Tributária).
 *
 * Portado do emissor do Doctor Jads, que já emite em produção para Lucro Presumido/Real. Tudo aqui é
 * puro (sem rede, sem Firebase) para poder ser testado: monta e assina o RPS, o pedido de lote, o
 * envelope SOAP e o pedido de cancelamento, e interpreta o retorno.
 *
 * Regras confirmadas pelo emissor do Doctor Jads / manual do webservice:
 *  - Assinatura do RPS v2: cadeia de posições fixas (IM com 12 dígitos) assinada com RSA-SHA1.
 *  - O pedido inteiro leva XMLDSig enveloped (RSA-SHA1, C14N, URI=""), sem atributo Id na raiz.
 *  - Versao fica só no Cabecalho; Cabecalho e RPS resetam o namespace (xmlns="").
 *  - ValorPIS/COFINS/INSS/IR/CSLL são obrigatórios no layout 2 (zerados quando não há retenção). ValorIR = IRRF retido;
 *    a retenção de PIS+COFINS+CSLL vai SOMADA em ValorCSLL (PIS/COFINS preenchidos viram "total da operação" no PDF). RetencaoPisCofins (opcional no XSD v02-5, logo antes de ValorFinalCobrado) diz quais foram retidos.
 *  - O XML gerado aqui foi validado contra TiposNFe_v02.xsd / PedidoEnvioLoteRPS_v02.xsd (schemas-reformatributaria-v02-5).
 *  - Cancelamento: assinatura de 20 posições (IM 8 + número da NFS-e 12) + XMLDSig do pedido.
 */
import crypto from "node:crypto";
import { SignedXml } from "xml-crypto";
import { primeiroCertPem } from "../nacional/assinatura";
import { apenasDigitos } from "../../util";
import type { EnderecoTomador } from "../../types";

export const NS_PAULISTANA = "http://www.prefeitura.sp.gov.br/nfe";
export const SERIE_RPS = "NUCLE"; // série própria do Núcleo (não colide com a "UNICA" de outros sistemas)
export const LAYOUT = 2;

export const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

import { calcularRetencoes, calcularIrrf, valoresRetencaoXml, ALIQ_RETENCAO, TIPOS_RETENCAO } from "./retencao";
export { calcularRetencoes, calcularIrrf, ALIQ_RETENCAO, TIPOS_RETENCAO };

export interface DadosRps {
  inscricaoMunicipal: string;
  serie: string;
  numero: number;
  dataEmissao: string; // AAAA-MM-DD
  issRetido: boolean;
  valor: number;
  codigoServico: string; // código do serviço da Prefeitura (5 dígitos, ex.: 04030)
  aliquota: number; // fração (0.02 = 2%)
  tomador: { cpfCnpj: string; nome: string; email?: string; inscricaoMunicipal?: string; endereco?: EnderecoTomador };
  discriminacao: string;
  retencoes: { pis: number; cofins: number; csll: number }; // PIS/COFINS/CSLL retidos (componentes; no XML vão somados em ValorCSLL)
  irrf?: number; // IRRF retido (R$)
  tipoRetencao: string; // RetencaoPisCofins: 0, 3–9 (as mesmas opções da tela da Prefeitura)
  nbs: string;
  cLocPrestacao: string;
  cClassTrib: string;
  cIndOp: string;
  indFinal: 0 | 1;
}

/** Assinatura do RPS (RSA-SHA1 sobre a cadeia de posições fixas — manual, item 4.3.2, versão 2). */
export function assinarRps(r: DadosRps, privateKeyPem: string): string {
  const pad = (v: unknown, n: number) => String(v).padStart(n, "0");
  const doc = apenasDigitos(r.tomador.cpfCnpj);
  const indicador = !doc ? "3" : doc.length === 11 ? "1" : "2";
  const cadeia =
    pad(apenasDigitos(r.inscricaoMunicipal), 12) +
    String(r.serie).padEnd(5, " ") +
    pad(r.numero, 12) +
    r.dataEmissao.replace(/-/g, "") +
    "T" + // tributação no município
    "N" + // status: normal
    (r.issRetido ? "S" : "N") +
    pad(Math.round(r.valor * 100), 15) +
    pad(0, 15) + // deduções
    pad(r.codigoServico, 5) +
    indicador +
    (doc ? pad(doc, 14) : "0".repeat(14));
  const sign = crypto.createSign("RSA-SHA1");
  sign.update(cadeia, "ascii");
  return sign.sign(privateKeyPem, "base64");
}

/** Trechos opcionais do tomador no RPS (ordem do XSD: CPFCNPJ, InscricaoMunicipal, RazaoSocial, Endereco, Email). */
export function trechosTomador(t: DadosRps["tomador"]) {
  const e = t.endereco;
  const im = apenasDigitos(t.inscricaoMunicipal);
  const imOk = im && (!e?.uf || e.uf === "SP"); // a IM do tomador só vale para tomadores de São Paulo
  const cortar = (v: string, n: number) => esc(v.slice(0, n));
  const end = e && (e.logradouro || e.cep || e.bairro || e.codigoMunicipio || e.uf)
    ? `<EnderecoTomador>${e.logradouro ? `<Logradouro>${cortar(e.logradouro, 50)}</Logradouro>` : ""}${e.numero ? `<NumeroEndereco>${cortar(e.numero, 10)}</NumeroEndereco>` : ""}${e.complemento ? `<ComplementoEndereco>${cortar(e.complemento, 30)}</ComplementoEndereco>` : ""}${e.bairro ? `<Bairro>${cortar(e.bairro, 30)}</Bairro>` : ""}${e.codigoMunicipio.length === 7 ? `<Cidade>${e.codigoMunicipio}</Cidade>` : ""}${e.uf.length === 2 ? `<UF>${e.uf}</UF>` : ""}${e.cep.length >= 7 ? `<CEP>${e.cep}</CEP>` : ""}</EnderecoTomador>`
    : "";
  return {
    im: imOk ? `<InscricaoMunicipalTomador>${im}</InscricaoMunicipalTomador>` : "",
    end,
    email: t.email ? `<EmailTomador>${esc(t.email.slice(0, 75))}</EmailTomador>` : "",
  };
}

export function montarXmlRps(r: DadosRps, assinatura: string): string {
  const doc = apenasDigitos(r.tomador.cpfCnpj);
  const tagDoc = !doc ? `<NaoNIF>0</NaoNIF>` : doc.length === 11 ? `<CPF>${doc}</CPF>` : `<CNPJ>${doc}</CNPJ>`;
  const v = (n: number) => n.toFixed(2);
  const tt = trechosTomador(r.tomador);
  const rx = valoresRetencaoXml(r.retencoes);
  return `<RPS xmlns=""><Assinatura>${assinatura}</Assinatura><ChaveRPS><InscricaoPrestador>${apenasDigitos(r.inscricaoMunicipal)}</InscricaoPrestador><SerieRPS>${esc(r.serie)}</SerieRPS><NumeroRPS>${r.numero}</NumeroRPS></ChaveRPS><TipoRPS>RPS</TipoRPS><DataEmissao>${r.dataEmissao}</DataEmissao><StatusRPS>N</StatusRPS><TributacaoRPS>T</TributacaoRPS><ValorDeducoes>0.00</ValorDeducoes><ValorPIS>${v(rx.pis)}</ValorPIS><ValorCOFINS>${v(rx.cofins)}</ValorCOFINS><ValorINSS>0.00</ValorINSS><ValorIR>${v(r.irrf ?? 0)}</ValorIR><ValorCSLL>${v(rx.csll)}</ValorCSLL><CodigoServico>${r.codigoServico}</CodigoServico><AliquotaServicos>${r.aliquota}</AliquotaServicos><ISSRetido>${r.issRetido ? "true" : "false"}</ISSRetido><CPFCNPJTomador>${tagDoc}</CPFCNPJTomador>${tt.im}${r.tomador.nome && doc ? `<RazaoSocialTomador>${esc(r.tomador.nome)}</RazaoSocialTomador>` : ""}${tt.end}${tt.email}<Discriminacao>${esc(r.discriminacao)}</Discriminacao><RetencaoPisCofins>${r.tipoRetencao}</RetencaoPisCofins><ValorFinalCobrado>${v(r.valor)}</ValorFinalCobrado><ValorIPI>0.00</ValorIPI><ExigibilidadeSuspensa>0</ExigibilidadeSuspensa><NBS>${r.nbs}</NBS><cLocPrestacao>${r.cLocPrestacao}</cLocPrestacao><IBSCBS><finNFSe>0</finNFSe><indFinal>${r.indFinal}</indFinal><cIndOp>${r.cIndOp}</cIndOp><indDest>0</indDest><valores><trib><gIBSCBS><cClassTrib>${r.cClassTrib}</cClassTrib></gIBSCBS></trib></valores></IBSCBS></RPS>`;
}

export function montarPedidoEnvio(cnpj: string, dataEmissao: string, xmlRps: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><PedidoEnvioLoteRPS xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="${NS_PAULISTANA}"><Cabecalho Versao="${LAYOUT}" xmlns=""><CPFCNPJRemetente><CNPJ>${apenasDigitos(cnpj)}</CNPJ></CPFCNPJRemetente><transacao>true</transacao><dtInicio>${dataEmissao}</dtInicio><dtFim>${dataEmissao}</dtFim><QtdRPS>1</QtdRPS></Cabecalho>${xmlRps}</PedidoEnvioLoteRPS>`;
}

/** XMLDSig enveloped do pedido inteiro (a raiz não ganha atributo Id: o schema da Prefeitura o recusa). */
export function assinarPedido(xml: string, privateKeyPem: string, certPem: string, raiz: "PedidoEnvioLoteRPS" | "PedidoCancelamentoNFe"): string {
  const sig = new SignedXml({
    privateKey: privateKeyPem,
    publicCert: primeiroCertPem(certPem),
    signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1",
    canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
  });
  sig.addReference({
    xpath: `//*[local-name(.)='${raiz}']`,
    transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", "http://www.w3.org/TR/2001/REC-xml-c14n-20010315"],
    digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1",
    uri: "",
    isEmptyUri: true,
  });
  sig.computeSignature(xml);
  return sig.getSignedXml();
}

export type MetodoSoap = "EnvioLoteRPS" | "TesteEnvioLoteRPS" | "CancelamentoNFe";

/** Envelope SOAP 1.2 (só Content-Type, sem SOAPAction), como o emissor do Doctor Jads. */
export function montarEnvelopeSoap(metodo: MetodoSoap, mensagemXml: string, versaoSchema: number): string {
  return `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><${metodo}Request xmlns="${NS_PAULISTANA}"><VersaoSchema>${versaoSchema}</VersaoSchema><MensagemXML><![CDATA[${mensagemXml}]]></MensagemXML></${metodo}Request></soap:Body></soap:Envelope>`;
}

export function assinaturaCancelamento(inscricaoMunicipal: string, numeroNfe: string, privateKeyPem: string): string {
  const cadeia = apenasDigitos(inscricaoMunicipal).padStart(8, "0") + apenasDigitos(numeroNfe).padStart(12, "0");
  const sign = crypto.createSign("RSA-SHA1");
  sign.update(cadeia, "ascii");
  return sign.sign(privateKeyPem, "base64");
}

export function montarPedidoCancelamento(p: { cnpj: string; inscricaoMunicipal: string; numeroNfe: string; codigoVerificacao: string }, assinatura: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><PedidoCancelamentoNFe xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="${NS_PAULISTANA}"><Cabecalho Versao="1" xmlns=""><CPFCNPJRemetente><CNPJ>${apenasDigitos(p.cnpj)}</CNPJ></CPFCNPJRemetente><transacao>true</transacao></Cabecalho><Detalhe xmlns=""><ChaveNFe><InscricaoPrestador>${apenasDigitos(p.inscricaoMunicipal)}</InscricaoPrestador><NumeroNFe>${apenasDigitos(p.numeroNfe)}</NumeroNFe><CodigoVerificacao>${esc(p.codigoVerificacao)}</CodigoVerificacao></ChaveNFe><AssinaturaCancelamento>${assinatura}</AssinaturaCancelamento></Detalhe></PedidoCancelamentoNFe>`;
}

/** Desembrulha o <RetornoXML> do SOAP e decodifica as entidades (o "&amp;" por último, para não decodificar duas vezes). */
export function normalizarResposta(bruto: string): string {
  if (!bruto) return bruto;
  const aninhado = bruto.match(/<(?:\w+:)?RetornoXML[^>]*>([\s\S]*?)<\/(?:\w+:)?RetornoXML>/i);
  return (aninhado ? aninhado[1] : bruto)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

export interface RetornoPaulistana {
  sucesso: boolean | null; // null = não veio <Sucesso> (resposta inesperada)
  erros: { codigo: string; descricao: string; complemento: string }[];
  chaveNfe?: { inscricaoPrestador: string; numeroNfe: string; codigoVerificacao: string };
  resumo: string;
}

const tag = (xml: string, t: string) => xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`, "i"))?.[1]?.trim() || "";

export function lerRetorno(xmlNormalizado: string): RetornoPaulistana {
  const xml = xmlNormalizado || "";
  const s = xml.match(/<Sucesso>(true|false)<\/Sucesso>/i)?.[1]?.toLowerCase();
  const sucesso = s === "true" ? true : s === "false" ? false : null;
  const erros = [...xml.matchAll(/<Erro[^>]*>([\s\S]*?)<\/Erro>/gi)].map((m) => ({
    codigo: tag(m[1], "Codigo"), descricao: tag(m[1], "Descricao"), complemento: "",
  })).filter((e) => e.codigo || e.descricao);
  const bloco = xml.match(/<ChaveNFe>([\s\S]*?)<\/ChaveNFe>/i)?.[1] || "";
  const chaveNfe = bloco
    ? { inscricaoPrestador: tag(bloco, "InscricaoPrestador"), numeroNfe: tag(bloco, "NumeroNFe") || tag(bloco, "Numero"), codigoVerificacao: tag(bloco, "CodigoVerificacao") }
    : undefined;
  const fault = xml.match(/<faultstring>([\s\S]*?)<\/faultstring>/i)?.[1] || xml.match(/<(?:\w+:)?Text[^>]*>([\s\S]*?)<\/(?:\w+:)?Text>/i)?.[1];
  if (sucesso === false && !erros.length) erros.push({ codigo: "—", descricao: tag(xml, "Mensagem") || "A Prefeitura recusou o pedido sem detalhar o motivo.", complemento: "" });
  if (sucesso === null && fault) erros.push({ codigo: "SOAP", descricao: fault.trim(), complemento: "" });
  const resumo = sucesso
    ? chaveNfe?.numeroNfe ? `NFS-e nº ${chaveNfe.numeroNfe} emitida.` : "A Prefeitura validou o pedido."
    : erros.length ? erros.map((e) => `${e.codigo !== "—" ? `${e.codigo} ` : ""}${e.descricao}`).join(" · ") : "Resposta inesperada da Prefeitura — veja o XML de retorno.";
  return { sucesso, erros, chaveNfe, resumo };
}

/** Página oficial da Prefeitura que exibe/imprime a NFS-e. */
export function linkNfse(c: { inscricaoPrestador: string; numeroNfe: string; codigoVerificacao: string }): string | null {
  const ins = apenasDigitos(c.inscricaoPrestador);
  const nf = apenasDigitos(c.numeroNfe).replace(/^0+(?=\d)/, "");
  const ver = String(c.codigoVerificacao || "").replace(/[^A-Za-z0-9]/g, "");
  return ins && nf && ver ? `https://nfe.prefeitura.sp.gov.br/contribuinte/notaprint.aspx?inscricao=${ins}&nf=${nf}&verificacao=${ver}` : null;
}
