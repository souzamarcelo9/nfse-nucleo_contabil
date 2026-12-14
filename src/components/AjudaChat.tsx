"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, X } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import { api } from "@/lib/api";

interface Msg { papel: "usuario" | "assistente"; texto: string; escalar?: boolean; modo?: string }

const SUGESTOES = [
  "Tive o erro E0314, o que faço?",
  "Como corrigir e reenviar uma nota rejeitada?",
  "Emiti no portal do governo mas aparece rejeitada aqui",
  "Onde configuro o IRRF?",
];

/** Assistente de ajuda: botão flutuante + painel de chat que responde com base na base de conhecimento do sistema. */
export default function AjudaChat() {
  const { escritorioId, empresa } = useApp();
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy, aberto]);

  const notaId = pathname?.match(/^\/notas\/([A-Za-z0-9_-]{3,64})$/)?.[1];

  async function enviar(pergunta: string) {
    const p = pergunta.trim(); if (!p || busy || !escritorioId) return;
    const historico = msgs.map((m) => ({ papel: m.papel, texto: m.texto }));
    setMsgs((x) => [...x, { papel: "usuario", texto: p }]); setTexto(""); setBusy(true);
    try {
      const r = await api(`/api/e/${escritorioId}/ajuda`, { corpo: { pergunta: p, historico, contexto: { pagina: pathname, notaId, empresaId: empresa?.id } } });
      setMsgs((x) => [...x, { papel: "assistente", texto: r.resposta, escalar: r.escalar, modo: r.modo }]);
    } catch (e: any) {
      setMsgs((x) => [...x, { papel: "assistente", texto: e.message || "Não consegui responder agora. Tente de novo em instantes.", escalar: true }]);
    } finally { setBusy(false); }
  }

  if (!escritorioId) return null;
  return (
    <>
      {!aberto && (
        <button onClick={() => setAberto(true)} className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-brand-800 text-white px-4 py-3 shadow-lg hover:bg-brand-900" aria-label="Abrir assistente de ajuda">
          <MessageCircle size={18} /> <span className="text-sm font-medium">Ajuda</span>
        </button>
      )}
      {aberto && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[24rem] h-[32rem] max-h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-2xl border border-black/10 flex flex-col overflow-hidden" role="dialog" aria-label="Assistente de ajuda">
          <div className="flex items-center gap-2 px-4 py-3 bg-brand-800 text-white">
            <MessageCircle size={18} />
            <div className="flex-1"><p className="text-sm font-semibold leading-tight">Assistente Núcleo</p><p className="text-[11px] opacity-80 leading-tight">Tire dúvidas e resolva erros de emissão</p></div>
            <button onClick={() => setAberto(false)} aria-label="Fechar" className="p-1 rounded hover:bg-white/10"><X size={16} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-sm bg-ink-50/40">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <p className="text-ink-700">Olá! Cole aqui o erro que apareceu (com o código, ex.: <b>E0932</b>) ou escreva a sua dúvida.{notaId && " Estou vendo a nota que você abriu."}</p>
                <div className="flex flex-wrap gap-1.5">{SUGESTOES.map((s) => <button key={s} onClick={() => enviar(s)} className="text-xs rounded-full border border-brand-200 bg-white px-2.5 py-1 text-brand-800 hover:bg-brand-50 text-left">{s}</button>)}</div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.papel === "usuario" ? "flex justify-end" : "flex justify-start"}>
                <div className={`max-w-[88%] rounded-2xl px-3 py-2 whitespace-pre-wrap leading-relaxed ${m.papel === "usuario" ? "bg-brand-800 text-white" : m.escalar ? "bg-amber-50 border border-amber-200 text-ink-900" : "bg-white border border-black/10 text-ink-900"}`}>
                  {m.escalar && m.papel === "assistente" && <p className="text-[11px] font-semibold text-amber-800 mb-1">Acione o time de desenvolvimento</p>}
                  {m.texto}
                </div>
              </div>
            ))}
            {busy && <div className="flex justify-start"><div className="rounded-2xl bg-white border border-black/10 px-3 py-2 text-ink-500">Procurando na base…</div></div>}
            <div ref={fim} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); enviar(texto); }} className="flex items-end gap-2 p-3 border-t border-black/10 bg-white">
            <textarea className="input flex-1 resize-none text-sm" rows={2} maxLength={1000} value={texto} placeholder="Escreva a sua dúvida…" onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(texto); } }} />
            <button className="btn-primary h-10 px-3" disabled={busy || !texto.trim()} aria-label="Enviar"><Send size={16} /></button>
          </form>
          <p className="px-3 pb-2 text-[10px] text-ink-500 bg-white">Respostas baseadas na base de ajuda do sistema. Dúvidas tributárias: confirme com o contador.</p>
        </div>
      )}
    </>
  );
}
