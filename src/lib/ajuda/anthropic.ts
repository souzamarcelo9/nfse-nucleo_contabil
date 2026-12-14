import type { ChamarModelo } from "./assistente";

export const MODELO_PADRAO = "claude-haiku-5-5";

/** Chamada à API de mensagens da Anthropic (chave só no servidor: ANTHROPIC_API_KEY). */
export function chamadorAnthropic(apiKey: string, modelo = process.env.AJUDA_MODELO || MODELO_PADRAO, fetcher: typeof fetch = fetch): ChamarModelo {
  return async (system, messages) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 25_000);
    try {
      const r = await fetcher("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctl.signal,
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: modelo, max_tokens: 700, system, messages }),
      });
      if (!r.ok) throw new Error(`Anthropic HTTP ${r.status}`);
      const j: any = await r.json();
      return (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    } finally { clearTimeout(t); }
  };
}
