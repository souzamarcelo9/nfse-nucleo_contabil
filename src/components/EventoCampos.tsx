"use client";
import { useState } from "react";
import { Campo } from "@/components/ui";
import { EnderecoCampos } from "@/components/EnderecoCampos";
import { ENDERECO_VAZIO } from "@/lib/nfse/tomador";
import type { AtvEvento, EnderecoTomador } from "@/lib/nfse/types";

/** Grupo "Atividade / evento" exigido nos serviços do item 12 da lista (espetáculos, shows, eventos, recreação...). */
export function EventoCampos({ valor, onChange, onErro }: { valor: AtvEvento; onChange: (e: AtvEvento) => void; onErro?: (m: string) => void }) {
  const [modo, setModo] = useState<"endereco" | "codigo">(valor.idAtvEvt ? "codigo" : "endereco");
  const set = (p: Partial<AtvEvento>) => onChange({ ...valor, ...p });
  return (
    <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-4 space-y-3">
      <div>
        <p className="font-medium text-sm">Atividade / evento</p>
        <p className="text-xs text-ink-500">Este serviço exige a identificação do evento na nota (regra do Emissor Nacional para o item 12 da lista de serviços).</p>
      </div>
      <Campo rotulo="Nome do evento" dica={`${valor.nome.length}/255`}><input className="input" maxLength={255} value={valor.nome} onChange={(e) => set({ nome: e.target.value })} /></Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Data de início"><input type="date" className="input" value={valor.dtIni} onChange={(e) => set({ dtIni: e.target.value, dtFim: valor.dtFim && valor.dtFim < e.target.value ? e.target.value : valor.dtFim })} /></Campo>
        <Campo rotulo="Data de fim"><input type="date" className="input" min={valor.dtIni || undefined} value={valor.dtFim} onChange={(e) => set({ dtFim: e.target.value })} /></Campo>
      </div>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="radio" checked={modo === "endereco"} onChange={() => { setModo("endereco"); set({ idAtvEvt: "" }); }} /> Informar o endereço do evento</label>
        <label className="flex items-center gap-2"><input type="radio" checked={modo === "codigo"} onChange={() => { setModo("codigo"); set({ endereco: undefined }); }} /> Tenho o código do evento da prefeitura</label>
      </div>
      {modo === "codigo"
        ? <Campo rotulo="Código do evento (da prefeitura)" dica="Até 30 caracteres, conforme o município onde o evento ocorre."><input className="input sm:max-w-xs" maxLength={30} value={valor.idAtvEvt || ""} onChange={(e) => set({ idAtvEvt: e.target.value })} /></Campo>
        : <div><span className="label">Local do evento</span>
            <EnderecoCampos valor={(valor.endereco || ENDERECO_VAZIO) as EnderecoTomador} onChange={(endereco) => set({ endereco })} onErro={onErro} />
            <p className="text-xs text-ink-500 mt-2">O município do endereço passa a ser o local da prestação do serviço na nota.</p></div>}
    </div>
  );
}
