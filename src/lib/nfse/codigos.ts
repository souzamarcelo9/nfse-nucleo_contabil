/** Varredura dos códigos complementares municipais (001–099) com concorrência limitada e orçamento de tempo. Módulo puro. */
export const FAIXA_CODIGOS = Array.from({ length: 99 }, (_, i) => String(i + 1).padStart(3, "0"));

export interface Sondagem { habilitado: boolean; aliquota: number | null }

export async function varrerCodigos(
  sondar: (codigo: string) => Promise<Sondagem>,
  opts: { concorrencia?: number; orcamentoMs?: number; agora?: () => number; faixa?: string[] } = {},
): Promise<{ achados: { c: string; aliquota: number | null }[]; parcial: boolean; testados: number }> {
  const agora = opts.agora ?? Date.now, inicio = agora();
  const fila = [...(opts.faixa ?? FAIXA_CODIGOS)];
  const achados: { c: string; aliquota: number | null }[] = [];
  let testados = 0, parcial = false;
  await Promise.all(Array.from({ length: opts.concorrencia ?? 8 }, async () => {
    while (fila.length) {
      if (agora() - inicio > (opts.orcamentoMs ?? 24_000)) { parcial = true; return; }
      const c = fila.shift()!;
      try { const r = await sondar(c); testados++; if (r.habilitado) achados.push({ c, aliquota: r.aliquota }); } catch { /* falha de rede em um código não derruba a lista */ }
    }
  }));
  if (fila.length) parcial = true;
  achados.sort((a, b) => a.c.localeCompare(b.c));
  return { achados, parcial, testados };
}
