/**
 * Provedor da Nota Fiscal Paulistana: transporte (SOAP com TLS mútuo) e as duas operações — emitir e cancelar.
 *
 * A Prefeitura tem um único endpoint. O "ambiente de testes" do Núcleo usa o método TesteEnvioLoteRPS, que
 * valida tudo (schema, assinatura, cadastro, regras) mas NÃO gera NFS-e; "produção" usa o EnvioLoteRPS.
 */
import https from "node:https";
import axios from "axios";
import type { Ambiente } from "../../types";
import type { Credencial } from "../nacional/sefin";
import {
  LAYOUT, assinarPedido, assinarRps, assinaturaCancelamento, lerRetorno, linkNfse, montarEnvelopeSoap, montarPedidoCancelamento,
  montarPedidoEnvio, montarXmlRps, normalizarResposta, type DadosRps, type MetodoSoap, type RetornoPaulistana,
} from "./xml";

export const URL_PAULISTANA = "https://nfews.prefeitura.sp.gov.br/lotenfe.asmx";

export async function enviarSoap(envelope: string, cred: Credencial): Promise<string> {
  const agent = new https.Agent({ key: cred.keyPem, cert: cred.certPem, minVersion: "TLSv1.2" });
  try {
    const r = await axios.post(URL_PAULISTANA, envelope, {
      httpsAgent: agent,
      headers: { "Content-Type": "application/soap+xml;charset=UTF-8" },
      timeout: 25000,
      validateStatus: () => true, // um Fault SOAP vem como HTTP 500 e é resposta válida
      transformResponse: (d) => d,
    });
    return String(r.data ?? "");
  } catch (e) {
    if ((e as { code?: string }).code === "ECONNABORTED") throw new Error("Tempo esgotado ao conectar com a Prefeitura.");
    throw e;
  }
}

export interface ResultadoPaulistana {
  ok: boolean; // a Prefeitura respondeu Sucesso = true
  teste: boolean; // foi só validação (TesteEnvioLoteRPS): nenhuma NFS-e foi gerada
  retorno: RetornoPaulistana;
  pedidoXml: string; // pedido assinado enviado
  respostaXml: string; // retorno normalizado
  link: string | null;
  falhaDeRede?: string;
}

export async function emitirRps(p: { cnpj: string; rps: DadosRps; cred: Credencial; ambiente: Ambiente }): Promise<ResultadoPaulistana> {
  const teste = p.ambiente !== "producao";
  const pedido = assinarPedido(montarPedidoEnvio(p.cnpj, p.rps.dataEmissao, montarXmlRps(p.rps, assinarRps(p.rps, p.cred.keyPem))), p.cred.keyPem, p.cred.certPem, "PedidoEnvioLoteRPS");
  const envelope = montarEnvelopeSoap(teste ? "TesteEnvioLoteRPS" : "EnvioLoteRPS", pedido, LAYOUT);
  let bruto: string;
  try { bruto = await enviarSoap(envelope, p.cred); }
  catch (e) {
    const msg = (e as Error).message;
    const retorno: RetornoPaulistana = { sucesso: null, erros: [], resumo: `Falha ao falar com a Prefeitura: ${msg}` };
    return { ok: false, teste, retorno, pedidoXml: pedido, respostaXml: "", link: null, falhaDeRede: msg };
  }
  const respostaXml = normalizarResposta(bruto);
  const retorno = lerRetorno(respostaXml);
  const link = retorno.chaveNfe ? linkNfse(retorno.chaveNfe) : null;
  return { ok: retorno.sucesso === true, teste, retorno, pedidoXml: pedido, respostaXml, link };
}

export async function cancelarNfe(p: {
  cnpj: string; inscricaoMunicipal: string; numeroNfe: string; codigoVerificacao: string; cred: Credencial;
}): Promise<{ ok: boolean; retorno: RetornoPaulistana; pedidoXml: string; respostaXml: string; falhaDeRede?: string }> {
  const assinatura = assinaturaCancelamento(p.inscricaoMunicipal, p.numeroNfe, p.cred.keyPem);
  const pedido = assinarPedido(montarPedidoCancelamento(p, assinatura), p.cred.keyPem, p.cred.certPem, "PedidoCancelamentoNFe");
  const envelope = montarEnvelopeSoap("CancelamentoNFe" as MetodoSoap, pedido, 1);
  let bruto: string;
  try { bruto = await enviarSoap(envelope, p.cred); }
  catch (e) {
    const msg = (e as Error).message;
    return { ok: false, retorno: { sucesso: null, erros: [], resumo: `Falha ao falar com a Prefeitura: ${msg}` }, pedidoXml: pedido, respostaXml: "", falhaDeRede: msg };
  }
  const respostaXml = normalizarResposta(bruto);
  const retorno = lerRetorno(respostaXml);
  return { ok: retorno.sucesso === true, retorno, pedidoXml: pedido, respostaXml };
}
