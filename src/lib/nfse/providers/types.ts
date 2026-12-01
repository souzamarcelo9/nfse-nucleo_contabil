import type { Ambiente, EntradaEmissao, Empresa, ErroSefin } from "../types";
import type { Credencial } from "./nacional/sefin";

/**
 * Contrato de um provedor de emissão. O "nacional" (Sefin Nacional) é o único
 * implementado; um provedor de prefeitura própria (ex.: ABRASF/SOAP) implementa
 * a mesma interface e é registrado em `providers/index.ts`.
 */
export interface ResultadoEmissao {
  ok: boolean;
  http?: number;
  chaveAcesso?: string;
  idDps?: string;
  nfseXml?: string;
  dpsXml: string; // DPS assinada que foi enviada
  erros: ErroSefin[];
  resumo: string;
  bruto?: string;
  alertas?: unknown[];
  algoritmoUsado?: "sha1" | "sha256";
  enviouIM?: boolean;
  esquemaUsado?: { finNFSe: boolean; indDest: boolean };
  falhaDeRede?: string;
}

export interface ResultadoCancelamento {
  ok: boolean;
  http?: number;
  eventoXml?: string;
  pedidoXml: string;
  erros: ErroSefin[];
  resumo: string;
  bruto?: string;
  falhaDeRede?: string;
}

export interface ProvedorNfse {
  id: string;
  emitir(p: {
    empresa: Empresa; cred: Credencial; entrada: EntradaEmissao; ambiente: Ambiente;
    numero: { nDPS: number; serie: string; reaproveitada: boolean };
  }): Promise<ResultadoEmissao>;
  cancelar(p: {
    empresa: Empresa; cred: Credencial; ambiente: Ambiente; chaveAcesso: string; cMotivo: string; xMotivo: string;
  }): Promise<ResultadoCancelamento>;
  danfse(p: { ambiente: Ambiente; chaveAcesso: string; cred: Credencial }): Promise<{ ok: true; pdf: Buffer } | { ok: false; http: number; mensagem: string }>;
}
