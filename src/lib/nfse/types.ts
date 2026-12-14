export type Ambiente = "homologacao" | "producao";

/** Rótulos do ambiente. No Sistema Nacional "homologação" e "produção restrita"
 * são o mesmo ambiente de testes (sem validade fiscal). */
export const AMBIENTES: Record<Ambiente, { rotulo: string; curto: string; fiscal: boolean }> = {
  homologacao: { rotulo: "Produção restrita (testes, sem validade fiscal)", curto: "Produção restrita", fiscal: false },
  producao: { rotulo: "Produção (validade fiscal)", curto: "Produção", fiscal: true },
};

export type RegimeId = "simples_me_epp" | "nao_optante";

/** Sistema que emite a NFS-e da empresa: Emissor Nacional (padrão) ou Nota Paulistana (webservice da Prefeitura de SP). */
export type EmissorId = "nacional" | "paulistana";

/** Padrões da empresa para a Nota Paulistana (podem ser ajustados nota a nota na emissão). */
export interface ConfigPaulistana {
  codigoServico: string; // código do serviço da Prefeitura, 5 dígitos (ex.: 04030)
  aliquota: number; // ISS em % (ex.: 2)
  nbs: string; // 9 dígitos
  cClassTrib: string; // 6 dígitos (IBS/CBS)
  cIndOp: string; // 6 dígitos (IBS/CBS)
  retencaoPJ: string; // tipo de retenção PIS/COFINS/CSLL padrão quando o tomador é pessoa jurídica (0, 3–9)
  irrfPJ?: number; // % de IRRF retido por padrão quando o tomador é pessoa jurídica (ex.: 1,5); 0/ausente = não retém
}

export interface Endereco {
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  municipio?: string;
  uf?: string;
  codigoMunicipio?: string;
}

export interface ServicoFavorito {
  id: string;
  apelido: string;
  cTribNac: string;
  cTribMun?: string;
  discriminacao?: string;
  valor?: number;
}

export interface CertificadoMeta {
  status: "configurado" | "ausente";
  titular?: string;
  cnpj?: string | null;
  validoAte?: string;
  atualizadoEm?: string;
}

export interface Empresa {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string;
  inscricaoMunicipal?: string;
  email?: string;
  telefone?: string;
  endereco?: Endereco;
  codigoMunicipio: string; // IBGE do município emissor (por ora só São Paulo)
  regime: RegimeId;
  regApTribSN: number; // 1 = tudo apurado pelo Simples Nacional
  ibscbs?: ConfigIbsCbs; // NBS + grupo IBS/CBS no DPS (como o portal nacional)
  pAliqPis?: number; // não optante: alíquotas informadas no grupo piscofins (padrão 0,65 / 3,00 — Lucro Presumido)
  pAliqCofins?: number;
  pTotTribFed?: number; // % aproximado de tributos federais (não optantes, Lei 12.741)
  pTotTribEst?: number;
  pTotTribMun?: number;
  pTotTribSN: number; // % aproximado de tributos (alíquota efetiva do Simples)
  emissor?: EmissorId; // ausente = nacional
  paulistana?: ConfigPaulistana;
  irrfPJ?: number; // % de IRRF retido por padrão quando o tomador é PJ (não optantes; ex.: 1,5)
  aliquotaIss?: number; // % do ISS — só para não optantes e só se o município não estiver ativo no Sistema Nacional (E0619)
  ambiente: Ambiente;
  serieDps?: string; // série da DPS (1–49999). Cada série tem numeração própria.
  cTribNacPadrao?: string;
  cTribMunPadrao?: string; // opcional: o código complementar só é exigido por alguns municípios/serviços
  /** Aprendido na última emissão aceita, por serviço (chave "s" + cTribNac, ex.: s040101). Vazio = emitiu sem código. */
  cTribMunUsado?: Record<string, string>;
  servicosFavoritos?: ServicoFavorito[];
  certificado?: CertificadoMeta;
  // Aprendidos automaticamente na primeira emissão aceita:
  nfseEnviaIM?: boolean;
  nfseAssinatura?: "sha1" | "sha256";
  /** Esquema do DPS aceito pela Sefin em cada ambiente (aprendido; ver ESQUEMA_PADRAO). */
  nfseEsquema?: Partial<Record<Ambiente, { finNFSe: boolean; indDest: boolean }>>;
  ativo?: boolean;
}

export interface EnderecoTomador {
  cep: string; logradouro: string; numero: string; complemento: string; bairro: string; municipio: string; uf: string;
  codigoMunicipio: string; // IBGE, 7 dígitos
}

/** Grupo Atividade/Evento da DPS (obrigatório nos serviços do item 12 da LC 116). Identifica o local por código da prefeitura OU endereço. */
export interface AtvEvento { nome: string; dtIni: string; dtFim: string; idAtvEvt?: string; endereco?: EnderecoTomador }

export interface TomadorNota {
  cpfCnpj: string;
  nome: string;
  email?: string;
  fone?: string;
  inscricaoMunicipal?: string;
  endereco?: EnderecoTomador;
}

export type StatusNota = "processando" | "autorizada" | "rejeitada" | "cancelada" | "erro" | "validada"; // validada = teste da Nota Paulistana (nenhuma NFS-e gerada)

export interface ErroSefin {
  codigo: string;
  descricao: string;
  complemento: string;
}

/** IBS/CBS + NBS no Emissor Nacional (opcional por empresa). */
export interface ConfigIbsCbs { ativo: boolean; nbs: string; cst: string; cClassTrib: string; cIndOp: string; tpOper: string }
/** Imóvel da operação (grupo imovel do IBSCBS): CIB OU endereço. */
export interface ImovelNota { cib?: string; cep: string; logradouro: string; numero: string; complemento?: string; bairro: string }

export interface EntradaEmissao {
  chaveIdempotencia: string; // uuid gerado no navegador: o mesmo clique nunca emite duas notas
  tomador: TomadorNota;
  cTribNac: string;
  cTribMun?: string;
  discriminacao: string;
  valor: number;
  issRetido: boolean;
  dCompet?: string; // AAAA-MM-DD (padrão: hoje)
  atvEvento?: AtvEvento; // serviços do item 12 (eventos)
  semIbsCbs?: boolean; // emitir esta nota sem o grupo IBS/CBS (ex.: terreno/lote sem CIB)
  imovel?: ImovelNota; // grupo IBSCBS/imovel (empresas com IBS/CBS ativo)
  irrfPerc?: number; // % de IRRF retido (só não optantes e tomador PJ); no Nacional vai em tribFed/vRetIRRF
  irrfValor?: number; // calculado no servidor: valor × irrfPerc
  /** Só para empresas da Nota Paulistana (no lugar de cTribNac/cTribMun). */
  paulistana?: {
    codigoServico: string; aliquota: number; tipoRetencao: string; nbs: string; cClassTrib: string; cIndOp: string;
    irrfPerc?: number; // % de IRRF retido (só tomador PJ)
  };
}
