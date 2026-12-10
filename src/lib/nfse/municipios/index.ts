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

const SINOP: MunicipioConfig = {
  ibge: "5107909", nome: "Sinop", uf: "MT", provedor: "nacional", layout: "1.01",
  cTribMunObrigatorio: false, sugerirCTribMun: () => "",
  observacoes: "Padrão nacional (ADN). Código complementar municipal opcional.",
};

export const MUNICIPIOS: Record<string, MunicipioConfig> = {
  [SAO_PAULO.ibge]: SAO_PAULO,
  [SINOP.ibge]: SINOP,
};

/** Dígito verificador do código IBGE de município (7 dígitos): pesos 1,2,1,2,1,2 nos 6 primeiros. */
export function ibgeValido(ibge: string): boolean {
  if (!/^\d{7}$/.test(ibge)) return false;
  const uf = Number(ibge.slice(0, 2));
  if (uf < 11 || uf > 53) return false;
  let soma = 0;
  for (let i = 0; i < 6; i++) { const p = Number(ibge[i]) * (i % 2 === 0 ? 1 : 2); soma += p > 9 ? p - 9 : p; }
  return (10 - (soma % 10)) % 10 === Number(ibge[6]);
}

export const MUNICIPIO_PADRAO = SAO_PAULO.ibge;

export function municipioPorIbge(ibge: string): MunicipioConfig {
  const m = MUNICIPIOS[ibge];
  if (m) return m;
  // Qualquer município aderente ao padrão nacional (ADN) emite pelo mesmo provedor; a Sefin recusa se ele não for conveniado.
  if (!ibgeValido(ibge)) throw new Error(`Código IBGE de município inválido: ${ibge}.`);
  return { ibge, nome: `IBGE ${ibge}`, uf: "", provedor: "nacional", layout: "1.01", cTribMunObrigatorio: false, sugerirCTribMun: () => "",
    observacoes: "Município do padrão nacional sem particularidades cadastradas." };
}
