/** Leitura tolerante de XML por tag (sem dependências — roda no navegador e no servidor). */
export const desesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Primeiro valor da tag dentro do trecho (ou ""). */
export function tag(xml: string | undefined, nome: string): string {
  if (!xml) return "";
  const m = xml.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`));
  return m ? desesc(m[1].trim()) : "";
}
/** Trecho interno do primeiro grupo com esse nome. */
export function grupo(xml: string | undefined, nome: string): string {
  if (!xml) return "";
  const m = xml.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`));
  return m ? m[1] : "";
}
export const numero = (s: string) => Number(String(s).replace(",", ".")) || 0;
