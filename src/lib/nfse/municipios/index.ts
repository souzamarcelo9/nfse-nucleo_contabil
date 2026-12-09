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
  // O cTribMun é opcional no leiaute (0-1) e os códigos variam por serviço (ex.: "001" não existe para 04.01.01 e
  // "097" existe — produção, 09/12/2026). Por isso não há sugestão fixa: o sistema aprende o código aceito em cada
  // serviço e a tela lista os códigos do município ("Ver códigos do município").
  cTribMunObrigatorio: false,
  sugerirCTribMun: () => "",
  observacoes: "Código complementar municipal opcional; use a lista de códigos do município quando o serviço exigir.",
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
