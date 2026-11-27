/**
 * Registro de municípios. Cada município aponta para um provedor de emissão
 * (hoje só o "nacional", Sefin Nacional) e um leiaute, e carrega as
 * particularidades locais. Para adicionar uma prefeitura: crie o arquivo do
 * município, registre aqui e, se ela tiver sistema próprio, implemente um
 * novo provedor em `providers/` (veja docs/ARQUITETURA.md).
 */
import type { VersaoLayout } from "../layouts";

export interface MunicipioConfig {
  ibge: string;
  nome: string;
  uf: string;
  provedor: "nacional";
  layout: VersaoLayout;
  /** O código complementar municipal (cTribMun) é obrigatório neste município? */
  cTribMunObrigatorio: boolean;
  /** Sugestão de código complementar quando a empresa ainda não definiu um. */
  sugerirCTribMun: (cTribNac: string) => string;
  observacoes?: string;
}

const SAO_PAULO: MunicipioConfig = {
  ibge: "3550308",
  nome: "São Paulo",
  uf: "SP",
  provedor: "nacional",
  layout: "1.01",
  cTribMunObrigatorio: true,
  // Conferido no Emissor Nacional (produção restrita, 18/11/2026): em SP o
  // complementar é obrigatório. "001" é o genérico para pessoa jurídica
  // (002/004 e 099 na medicina = profissional autônomo; 003/098 = regime
  // especial de sociedade). É só uma sugestão: confirme com "Conferir no município".
  sugerirCTribMun: () => "001",
  observacoes: "Em São Paulo o código complementar municipal é obrigatório na DPS.",
};

export const MUNICIPIOS: Record<string, MunicipioConfig> = {
  [SAO_PAULO.ibge]: SAO_PAULO,
};

export const MUNICIPIO_PADRAO = SAO_PAULO.ibge;

export function municipioPorIbge(ibge: string): MunicipioConfig {
  const m = MUNICIPIOS[ibge];
  if (!m) throw new Error(`Município ${ibge} ainda não é atendido por este sistema.`);
  return m;
}
