/** Utilidades puras compartilhadas pelo núcleo fiscal (sem dependência de framework). */

export const apenasDigitos = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Texto livre: tira caracteres de controle e espaços repetidos (o XSD não
 * aceita quebras de linha/tabs soltos em xDescServ). */
export function textoLivre(s: unknown, max: number): string {
  const limpo = String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s{2,}/g, " ").trim();
  return limpo.slice(0, max);
}

export const dec2 = (n: number | string): string => Number(n).toFixed(2);

/** Data/hora de São Paulo (UTC-03:00, sem horário de verão desde 2019) no
 * formato do XSD, com `recuoSegundos` de folga — a Sefin rejeita DPS com
 * data de emissão no futuro em relação ao relógio dela. */
export function agoraSaoPaulo(agora = new Date(), recuoSegundos = 60): { dhEmi: string; data: string } {
  const t = new Date(agora.getTime() - recuoSegundos * 1000 - 3 * 3600 * 1000);
  const iso = t.toISOString(); // já deslocado em -3h: o "Z" é só a mesma hora de parede
  return { dhEmi: `${iso.slice(0, 19)}-03:00`, data: iso.slice(0, 10) };
}

export function validarCpf(v: string): boolean {
  const d = apenasDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const t of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
    const dv = ((soma * 10) % 11) % 10;
    if (dv !== Number(d[t])) return false;
  }
  return true;
}

export function validarCnpj(v: string): boolean {
  const d = apenasDigitos(v);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = base.split("").reduce((s, c, i) => s + Number(c) * pesos[i], 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(d.slice(0, 12)) === Number(d[12]) && calc(d.slice(0, 13)) === Number(d[13]);
}

export const validarCpfCnpj = (v: string): boolean => {
  const n = apenasDigitos(v).length;
  return n === 11 ? validarCpf(v) : n === 14 ? validarCnpj(v) : false;
};

export function formatarCpfCnpj(v: string): string {
  const d = apenasDigitos(v);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return v;
}

export const formatarMoeda = (n: number | string): string =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
