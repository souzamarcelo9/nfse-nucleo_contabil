"use client";
import { useMemo, useState } from "react";
import { Search, Star } from "lucide-react";
import { SERVICOS, ITENS_LC116, buscarServicos, formatarCodigoServico, restricaoServico, type ServicoNacional } from "@/lib/nfse/servicos";
import type { ServicoFavorito } from "@/lib/nfse/types";

/** Busca em toda a lista nacional (por código ou palavras) + favoritos da empresa. */
export default function ServicoPicker({ selecionado, favoritos = [], onEscolher, onEscolherFavorito }: { selecionado?: string; favoritos?: ServicoFavorito[]; onEscolher: (s: ServicoNacional) => void; onEscolherFavorito?: (f: ServicoFavorito) => void }) {
  const [q, setQ] = useState("");
  const lista = useMemo(() => buscarServicos(q, 60), [q]);
  return (
    <div className="space-y-3">
      {favoritos.length > 0 && onEscolherFavorito && (
        <div>
          <p className="label flex items-center gap-1"><Star size={12} /> Favoritos da empresa</p>
          <div className="flex flex-wrap gap-2">{favoritos.map((f) => <button type="button" key={f.id} onClick={() => onEscolherFavorito(f)} className="text-xs px-3 py-1.5 rounded-full border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100">{f.apelido}</button>)}</div>
        </div>
      )}
      <div className="relative"><Search size={15} className="absolute left-3 top-2.5 text-ink-300" /><input className="input !pl-9" placeholder={`Buscar entre ${SERVICOS.length} serviços: código (ex.: 04.01) ou palavras (ex.: psicologia)`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ul className="border border-black/10 rounded-lg max-h-72 overflow-y-auto divide-y divide-black/5 bg-white">
        {lista.length === 0 && <li className="p-4 text-sm text-ink-500">Nenhum serviço encontrado.</li>}
        {lista.map((s) => {
          const bloq = restricaoServico(s);
          return (
            <li key={s.c}>
              <button type="button" disabled={!!bloq} onClick={() => onEscolher(s)} className={`w-full text-left px-3 py-2 text-sm flex gap-3 ${selecionado === s.c ? "bg-brand-50" : "hover:bg-ink-50"} disabled:opacity-50 disabled:cursor-not-allowed`}>
                <span className="font-mono text-xs text-brand-800 pt-0.5 shrink-0">{formatarCodigoServico(s.c)}</span>
                <span className="min-w-0"><span className="block">{s.d}</span><span className="block text-[11px] text-ink-500">Item {s.it} — {ITENS_LC116[s.it]?.slice(0, 80)}{bloq ? " · indisponível nesta versão" : ""}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
