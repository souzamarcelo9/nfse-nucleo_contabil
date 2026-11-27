import { montarDpsXml, montarPedidoCancelamentoXml, VERSAO_LEIAUTE } from "./dps-1.01";

/** Versões de leiaute disponíveis. Adicione `dps-X.YY.ts` e registre aqui. */
export const LAYOUTS = {
  "1.01": { montarDpsXml, montarPedidoCancelamentoXml, versao: VERSAO_LEIAUTE },
} as const;

export type VersaoLayout = keyof typeof LAYOUTS;
export const LAYOUT_PADRAO: VersaoLayout = "1.01";
