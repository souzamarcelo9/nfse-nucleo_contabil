/** Dados do tomador (endereço, IM) — módulo puro, usado no navegador e no servidor. Lança Error com mensagem para o usuário. */
import { apenasDigitos, textoLivre } from "./util";
import type { EnderecoTomador } from "./types";

export const ENDERECO_VAZIO: EnderecoTomador = { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", municipio: "", uf: "", codigoMunicipio: "" };

/** Normaliza e limita aos tamanhos do XSD nacional (xLgr 255, nro 60, xCpl 156, xBairro 60). Devolve undefined se estiver tudo em branco. */
export function normalizarEndereco(e: Partial<EnderecoTomador> | undefined | null): EnderecoTomador | undefined {
  if (!e) return undefined;
  const n: EnderecoTomador = {
    cep: apenasDigitos(e.cep), logradouro: textoLivre(e.logradouro, 255), numero: textoLivre(e.numero, 60), complemento: textoLivre(e.complemento, 156),
    bairro: textoLivre(e.bairro, 60), municipio: textoLivre(e.municipio, 60), uf: textoLivre(e.uf, 2).toUpperCase(), codigoMunicipio: apenasDigitos(e.codigoMunicipio),
  };
  if (!Object.values(n).some(Boolean)) return undefined;
  if (n.cep && n.cep.length !== 8) throw new Error("CEP do tomador deve ter 8 dígitos.");
  if (n.uf && !/^[A-Z]{2}$/.test(n.uf)) throw new Error("UF do tomador inválida.");
  if (n.codigoMunicipio && n.codigoMunicipio.length !== 7) throw new Error("Código IBGE do município do tomador deve ter 7 dígitos.");
  return n;
}

/** Campos que faltam para o Emissor Nacional (endNac exige município IBGE e CEP; xLgr e xBairro são obrigatórios). Vazio = ok. */
export function faltasEnderecoNacional(e: EnderecoTomador | undefined): string[] {
  if (!e) return [];
  const f: string[] = [];
  if (!e.cep) f.push("CEP");
  if (!e.logradouro) f.push("logradouro");
  if (!e.bairro) f.push("bairro");
  if (!e.codigoMunicipio) f.push("município (código IBGE)");
  return f;
}

export function normalizarInscricaoMunicipal(v: unknown): string {
  const d = apenasDigitos(v);
  if (d.length > 12) throw new Error("Inscrição municipal do tomador deve ter até 12 dígitos.");
  return d;
}
