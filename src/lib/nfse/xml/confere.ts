import { apenasDigitos } from "../util";
import { lerNfse } from "./ler-nfse";
import type { EntradaEmissao } from "../types";

/** A NFS-e achada pelo Id da DPS é mesmo a que estamos emitindo? (Evita "adotar" a nota de outro
 * sistema que usou a mesma série/número.) Compara tomador, serviço, valor e descrição. */
export function nfseConfereComEntrada(nfseXml: string, e: Pick<EntradaEmissao, "tomador" | "cTribNac" | "valor" | "discriminacao">): boolean {
  try {
    const r = lerNfse(nfseXml);
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    return r.servico.cTribNac === e.cTribNac && Math.abs(r.valorServico - e.valor) < 0.005
      && apenasDigitos(r.tomador.doc) === apenasDigitos(e.tomador.cpfCnpj) && norm(r.servico.descricao) === norm(e.discriminacao);
  } catch { return false; }
}
