/**
 * Cliente HTTP da Sefin Nacional / ADN. TLS mútuo com o certificado A1 da empresa.
 * Fluxo: monta a DPS → assina → GZip + base64 → POST /nfse { dpsXmlGZipB64 } (síncrono).
 */
import zlib from "node:zlib";
import https from "node:https";
import axios from "axios";
import { apenasDigitos } from "../../util";
import type { Ambiente, ErroSefin } from "../../types";
import { brutoDaResposta, extrairErrosDaResposta } from "./erros";

export const URLS: Record<Ambiente, string> = {
  homologacao: "https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional",
  producao: "https://sefin.nfse.gov.br/SefinNacional",
};
export const URLS_ADN: Record<Ambiente, string> = {
  homologacao: "https://adn.producaorestrita.nfse.gov.br",
  producao: "https://adn.nfse.gov.br",
};

/** GZip + base64 do XML em UTF-8. A Sefin só aceita se o XML declarar a
 * codificação (E1229) e sem prefixo de namespace (E1228). A declaração fica
 * fora do elemento assinado, então não altera a assinatura. */
const DECLARACAO_XML = '<?xml version="1.0" encoding="UTF-8"?>';
export function compactarXml(xml: string): string {
  const comDeclaracao = /^\s*<\?xml/i.test(xml) ? xml : DECLARACAO_XML + xml;
  return zlib.gzipSync(Buffer.from(comDeclaracao, "utf8")).toString("base64");
}
export const descompactarXml = (b64: string): string => zlib.gunzipSync(Buffer.from(b64, "base64")).toString("utf8");

export interface Credencial { keyPem: string; certPem: string }

const agentMtls = ({ keyPem, certPem }: Credencial) => new https.Agent({ key: keyPem, cert: certPem, minVersion: "TLSv1.2" });

async function chamar(opts: {
  ambiente: Ambiente; base?: "sefin" | "adn"; metodo: "GET" | "POST" | "HEAD"; caminho: string; corpo?: unknown; cred: Credencial; timeout?: number;
}) {
  const raiz = (opts.base === "adn" ? URLS_ADN : URLS)[opts.ambiente === "producao" ? "producao" : "homologacao"];
  const resp = await axios.request({
    method: opts.metodo,
    url: `${raiz}${opts.caminho}`,
    data: opts.corpo,
    httpsAgent: agentMtls(opts.cred),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    timeout: opts.timeout ?? 30000,
    validateStatus: () => true, // 400/403 trazem a lista de erros em JSON — é resposta válida, não exceção
  });
  return { http: resp.status, corpo: resp.data as any };
}

export type ResultadoEnvio =
  | { ok: true; http: number; idDps?: string; chaveAcesso: string; nfseXml: string; alertas: unknown[] }
  | { ok: false; http: number; erros: ErroSefin[]; bruto: string };

export async function enviarDps(p: { ambiente: Ambiente; dpsAssinadaXml: string; cred: Credencial }): Promise<ResultadoEnvio> {
  const { http, corpo } = await chamar({ ambiente: p.ambiente, metodo: "POST", caminho: "/nfse", cred: p.cred, corpo: { dpsXmlGZipB64: compactarXml(p.dpsAssinadaXml) } });
  if (http === 201 && corpo?.nfseXmlGZipB64) {
    return { ok: true, http, idDps: corpo.idDps, chaveAcesso: corpo.chaveAcesso, nfseXml: descompactarXml(corpo.nfseXmlGZipB64), alertas: corpo.alertas || [] };
  }
  return { ok: false, http, erros: extrairErrosDaResposta(corpo), bruto: brutoDaResposta(corpo) };
}

export type ResultadoEvento =
  | { ok: true; http: number; eventoXml: string }
  | { ok: false; http: number; erros: ErroSefin[]; bruto: string };

export async function enviarEvento(p: { ambiente: Ambiente; chaveAcesso: string; pedidoAssinadoXml: string; cred: Credencial }): Promise<ResultadoEvento> {
  const { http, corpo } = await chamar({
    ambiente: p.ambiente, metodo: "POST", caminho: `/nfse/${apenasDigitos(p.chaveAcesso)}/eventos`, cred: p.cred,
    corpo: { pedidoRegistroEventoXmlGZipB64: compactarXml(p.pedidoAssinadoXml) },
  });
  if (http === 201 && corpo?.eventoXmlGZipB64) return { ok: true, http, eventoXml: descompactarXml(corpo.eventoXmlGZipB64) };
  return { ok: false, http, erros: extrairErrosDaResposta(corpo), bruto: brutoDaResposta(corpo) };
}

/** Recupera a nota de uma DPS já enviada (resposta perdida, timeout...).
 * Evita emitir duas vezes: consulta pelo Id da DPS e, se existir, busca a NFS-e. */
export async function consultarPorIdDps(p: { ambiente: Ambiente; idDps: string; cred: Credencial }) {
  const r = await chamar({ ambiente: p.ambiente, metodo: "GET", caminho: `/dps/${p.idDps}`, cred: p.cred });
  if (r.http === 404) return { encontrada: false as const };
  if (r.http !== 200 || !r.corpo?.chaveAcesso) return { encontrada: false as const, http: r.http };
  const n = await chamar({ ambiente: p.ambiente, metodo: "GET", caminho: `/nfse/${r.corpo.chaveAcesso}`, cred: p.cred });
  if (n.http !== 200 || !n.corpo?.nfseXmlGZipB64) return { encontrada: true as const, chaveAcesso: String(r.corpo.chaveAcesso), nfseXml: null };
  return { encontrada: true as const, chaveAcesso: String(r.corpo.chaveAcesso), nfseXml: descompactarXml(n.corpo.nfseXmlGZipB64) };
}

/** Baixa o DANFSe (PDF oficial) do ADN pela chave de acesso. O endpoint
 * (`GET {adn}/danfse/{chave}`) vem de referências da comunidade, não do
 * manual: por isso devolve o diagnóstico (HTTP/mensagem) se não vier PDF. */
export async function baixarDanfse(p: { ambiente: Ambiente; chave: string; cred: Credencial; timeout?: number }) {
  const raiz = URLS_ADN[p.ambiente === "producao" ? "producao" : "homologacao"];
  const url = `${raiz}/danfse/${apenasDigitos(p.chave)}`;
  const resp = await axios.request({
    method: "GET", url, httpsAgent: agentMtls(p.cred), headers: { Accept: "application/pdf" },
    responseType: "arraybuffer", timeout: p.timeout ?? 30000, validateStatus: () => true,
  });
  const buf = Buffer.from(resp.data || []);
  if (resp.status === 200 && buf.subarray(0, 4).toString("latin1") === "%PDF") return { ok: true as const, http: 200, pdf: buf };
  const mensagem = buf.subarray(0, 400).toString("utf8").replace(/\s+/g, " ").trim();
  return { ok: false as const, http: resp.status, mensagem, url };
}

/** Parametrização do município (ADN): a alíquota só existe para códigos que o
 * município habilitou. `codigoServico9` = cTribNac (6) + código complementar (3). */
export async function consultarParametrizacao(p: { ambiente: Ambiente; codigoMunicipio: string; codigoServico9: string; competencia: string; cred: Credencial; formatos?: string[] }) {
  const mun = apenasDigitos(p.codigoMunicipio);
  const formatos = p.formatos?.length ? p.formatos : [`${p.competencia}T00:00:00`, `${p.competencia}T00:00:00Z`, p.competencia];
  let ultimo: { http: number; corpo: any; caminho: string } | null = null;
  for (const fmt of formatos) {
    const caminho = `/parametrizacao/${mun}/${p.codigoServico9}/${encodeURIComponent(fmt)}/aliquota`;
    const r = await chamar({ ambiente: p.ambiente, base: "adn", metodo: "GET", caminho, cred: p.cred, timeout: 20000 });
    ultimo = { ...r, caminho };
    if (r.http !== 400) break;
  }
  const r = ultimo!;
  const mapa = r.corpo?.aliquotas && typeof r.corpo.aliquotas === "object" ? r.corpo.aliquotas : {};
  const aliquotas = (Object.values(mapa).flat() as any[]).slice(0, 3).map((a) => ({ aliq: a.Aliq ?? a.aliq ?? null, incidencia: a.Incidencia ?? a.incidencia ?? null }));
  return {
    http: r.http,
    habilitado: r.http === 200 && aliquotas.length > 0,
    aliquotas,
    mensagem: (r.corpo && typeof r.corpo === "object" ? r.corpo.mensagem : null) || null,
    caminho: r.caminho,
    formato: decodeURIComponent(r.caminho.split("/")[4] || ""),
  };
}

/** Campos úteis do XML da NFS-e devolvido (número, data de processamento, status). */
export function extrairDadosNfse(nfseXml: string | null | undefined) {
  const pega = (tag: string) => nfseXml?.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1]?.trim() || null;
  return { nNFSe: pega("nNFSe"), dhProc: pega("dhProc"), cStat: pega("cStat"), xTribNac: pega("xTribNac"), vLiq: pega("vLiq") };
}
