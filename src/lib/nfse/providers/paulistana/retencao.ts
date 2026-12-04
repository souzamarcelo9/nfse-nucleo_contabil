/** Retenções federais da Nota Paulistana (puro: usado no servidor e no navegador). */

/** Tipo de retenção PIS/COFINS/CSLL (as mesmas opções da tela da Prefeitura). */
export const TIPOS_RETENCAO: Record<string, { rotulo: string; pis: boolean; cofins: boolean; csll: boolean }> = {
  "0": { rotulo: "0 — PIS/COFINS/CSLL não retidos", pis: false, cofins: false, csll: false },
  "3": { rotulo: "3 — PIS/COFINS/CSLL retidos", pis: true, cofins: true, csll: true },
  "4": { rotulo: "4 — PIS/COFINS retidos, CSLL não retido", pis: true, cofins: true, csll: false },
  "5": { rotulo: "5 — PIS retido, COFINS/CSLL não retidos", pis: true, cofins: false, csll: false },
  "6": { rotulo: "6 — COFINS retido, PIS/CSLL não retidos", pis: false, cofins: true, csll: false },
  "7": { rotulo: "7 — PIS não retido, COFINS/CSLL retidos", pis: false, cofins: true, csll: true },
  "8": { rotulo: "8 — PIS/COFINS não retidos, CSLL retido", pis: false, cofins: false, csll: true },
  "9": { rotulo: "9 — COFINS não retido, PIS/CSLL retidos", pis: true, cofins: false, csll: true },
};
/** Alíquotas das retenções na fonte entre pessoas jurídicas (Lei 10.833/03, art. 30). Confirmar com o contador. */
export const ALIQ_RETENCAO = { pis: 0.65, cofins: 3, csll: 1 };

export function calcularRetencoes(valor: number, tipo: string): { pis: number; cofins: number; csll: number } {
  const t = TIPOS_RETENCAO[tipo];
  if (!t) throw new Error("Tipo de retenção PIS/COFINS/CSLL inválido.");
  const r = (pct: number) => Math.round(valor * pct) / 100; // valor × pct% arredondado a centavos
  return { pis: t.pis ? r(ALIQ_RETENCAO.pis) : 0, cofins: t.cofins ? r(ALIQ_RETENCAO.cofins) : 0, csll: t.csll ? r(ALIQ_RETENCAO.csll) : 0 };
}

