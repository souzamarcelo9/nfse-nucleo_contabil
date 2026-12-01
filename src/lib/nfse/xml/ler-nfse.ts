import { grupo, numero, tag } from "./tags";

export interface ResumoNfse {
  chave: string; numero: string; serie: string; nDPS: string; ambiente: "producao" | "homologacao";
  competencia: string; emissao: string; // AAAA-MM-DD / ISO
  prestador: { cnpj: string; nome: string; im: string };
  tomador: { doc: string; nome: string; email: string; fone: string };
  servico: { cTribNac: string; cTribMun: string; descricao: string; nome: string };
  valorServico: number; valorLiquido: number; pTotTribSN: number;
  iss: { retido: boolean; aliquota: number; base: number; valor: number };
  /** Grupo IBSCBS devolvido pela Sefin na NFS-e (null enquanto a nota não trouxer esses tributos). */
  ibscbs: null | { base: number; pIBSUF: number; vIBSUF: number; pIBSMun: number; vIBSMun: number; vIBS: number; pCBS: number; vCBS: number };
}

/** Lê o XML de uma NFS-e (Padrão Nacional) e devolve os campos usados em importação e relatórios.
 * Lança erro se não for uma NFS-e. A leitura de IBS/CBS é tolerante a variações de nomes de tags:
 * valide com um XML real que traga o grupo antes de usar em apuração. */
export function lerNfse(xml: string): ResumoNfse {
  const chave = (xml.match(/<infNFSe[^>]*\sId="NFS(\d{50})"/) || [])[1];
  if (!chave) throw new Error("O arquivo não é um XML de NFS-e (sem chave de acesso).");
  const inf = grupo(xml, "infNFSe");
  const dps = grupo(inf, "infDPS");
  const semDps = inf.replace(/<DPS[\s\S]*<\/DPS>/, "");
  const emit = grupo(semDps, "emit");
  const toma = grupo(dps, "toma");
  const vNfse = grupo(semDps, "valores");
  const vDps = grupo(dps, "valores");
  const vServ = numero(tag(grupo(vDps, "vServPrest"), "vServ"));
  const gi = grupo(vNfse, "IBSCBS") || grupo(semDps, "IBSCBS");
  const iss = {
    retido: tag(grupo(vDps, "tribMun"), "tpRetISSQN") === "2",
    aliquota: numero(tag(vNfse, "pAliqAplic")), base: numero(tag(vNfse, "vBC")), valor: numero(tag(vNfse, "vISSQN")),
  };
  return {
    chave, numero: tag(semDps, "nNFSe"), serie: tag(dps, "serie"), nDPS: tag(dps, "nDPS"),
    ambiente: tag(dps, "tpAmb") === "1" ? "producao" : "homologacao",
    competencia: tag(dps, "dCompet"), emissao: tag(dps, "dhEmi") || tag(semDps, "dhProc"),
    prestador: { cnpj: tag(emit, "CNPJ") || tag(grupo(dps, "prest"), "CNPJ"), nome: tag(emit, "xNome"), im: tag(emit, "IM") || tag(grupo(dps, "prest"), "IM") },
    tomador: { doc: tag(toma, "CNPJ") || tag(toma, "CPF"), nome: tag(toma, "xNome"), email: tag(toma, "email"), fone: tag(toma, "fone") },
    servico: { cTribNac: tag(grupo(dps, "serv"), "cTribNac"), cTribMun: tag(grupo(dps, "serv"), "cTribMun"), descricao: tag(grupo(dps, "serv"), "xDescServ"), nome: tag(semDps, "xTribNac") },
    valorServico: vServ, valorLiquido: numero(tag(vNfse, "vLiq")) || vServ, pTotTribSN: numero(tag(grupo(vDps, "totTrib"), "pTotTribSN")),
    iss,
    ibscbs: gi ? {
      base: numero(tag(gi, "vBCIBSCBS") || tag(gi, "vBC")),
      pIBSUF: numero(tag(gi, "pIBSUF")), vIBSUF: numero(tag(gi, "vIBSUF")),
      pIBSMun: numero(tag(gi, "pIBSMun")), vIBSMun: numero(tag(gi, "vIBSMun")),
      vIBS: numero(tag(gi, "vIBSTot") || tag(gi, "vIBS")) || numero(tag(gi, "vIBSUF")) + numero(tag(gi, "vIBSMun")),
      pCBS: numero(tag(gi, "pCBS")), vCBS: numero(tag(gi, "vCBS")),
    } : null,
  };
}
