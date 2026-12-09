"use client";
import { useCallback, useRef, useState } from "react";
import { Search, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { mascaraCep, mascaraCpfCnpj } from "@/lib/formatos";
import { validarCnpj } from "@/lib/nfse/util";
import type { EnderecoTomador } from "@/lib/nfse/types";

export interface DadosReceita {
  cnpj: string; razaoSocial: string; nomeFantasia: string; email: string; telefone: string; situacao: string; aviso: string; fonte: string; endereco: EnderecoTomador;
}
interface Estado { carregando: boolean; dados: DadosReceita | null; erro: string }

/** Consulta de CNPJ com resultado visível ao lado do campo (e não no rodapé do formulário). */
export function useConsultaCnpj() {
  const [estado, setEstado] = useState<Estado>({ carregando: false, dados: null, erro: "" });
  const ultimo = useRef("");
  const buscar = useCallback(async (cnpjDigitos: string) => {
    if (!validarCnpj(cnpjDigitos)) { setEstado({ carregando: false, dados: null, erro: "Informe um CNPJ válido (14 dígitos) para buscar." }); return; }
    ultimo.current = cnpjDigitos;
    setEstado({ carregando: true, dados: null, erro: "" });
    try {
      const r = await api<DadosReceita>(`/api/consulta/cnpj?cnpj=${cnpjDigitos}`);
      if (ultimo.current === cnpjDigitos) setEstado({ carregando: false, dados: r, erro: "" });
    } catch (e: any) {
      if (ultimo.current === cnpjDigitos) setEstado({ carregando: false, dados: null, erro: e?.message || "Não foi possível consultar o CNPJ." });
    }
  }, []);
  /** Chame a cada alteração do campo: busca sozinho quando o CNPJ fica completo e válido. */
  const aoDigitar = useCallback((valor: string) => {
    const d = valor.replace(/\D/g, "");
    if (d.length === 14 && validarCnpj(d) && d !== ultimo.current) buscar(d);
    else if (d.length < 14) { ultimo.current = ""; setEstado((s) => (s.dados || s.erro ? { carregando: false, dados: null, erro: "" } : s)); }
  }, [buscar]);
  const limpar = useCallback(() => { ultimo.current = ""; setEstado({ carregando: false, dados: null, erro: "" }); }, []);
  return { estado, buscar, aoDigitar, limpar };
}

export function BotaoLupa({ onClick, carregando, desabilitado }: { onClick: () => void; carregando: boolean; desabilitado?: boolean }) {
  return (
    <button type="button" className="btn-secondary !px-3" onClick={onClick} disabled={carregando || desabilitado} title="Buscar dados do CNPJ na Receita" aria-label="Buscar CNPJ">
      {carregando ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
    </button>
  );
}

export function CartaoCnpj({ estado, onUsar, onDescartar }: { estado: Estado; onUsar: (d: DadosReceita) => void; onDescartar: () => void }) {
  if (estado.carregando) return <p className="text-sm text-ink-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Consultando os dados do CNPJ…</p>;
  if (estado.erro) return <p role="alert" className="text-sm rounded-lg bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2">{estado.erro}</p>;
  const d = estado.dados; if (!d) return null;
  const e = d.endereco;
  const linhaEnd = [e.logradouro, e.numero, e.complemento, e.bairro].filter(Boolean).join(", ");
  const inativa = !!d.aviso;
  return (
    <div className={`rounded-lg border p-3 text-sm space-y-1 ${inativa ? "border-amber-300 bg-amber-50" : "border-brand-200 bg-brand-50/50"}`}>
      <p className="font-medium text-brand-900">{d.razaoSocial}</p>
      {d.nomeFantasia && <p className="text-ink-500">Fantasia: {d.nomeFantasia}</p>}
      <p className="text-ink-500">{mascaraCpfCnpj(d.cnpj)}{d.situacao ? ` · Situação: ${d.situacao}` : ""}</p>
      {(linhaEnd || e.municipio) && <p className="text-ink-500">{linhaEnd}{linhaEnd && " — "}{[e.municipio, e.uf].filter(Boolean).join("/")}{e.cep ? ` · CEP ${mascaraCep(e.cep)}` : ""}</p>}
      {(d.email || d.telefone) && <p className="text-ink-500">{[d.email, d.telefone].filter(Boolean).join(" · ")}</p>}
      {inativa && <p className="text-amber-800">{d.aviso}</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => onUsar(d)}>Preencher com estes dados</button>
        <button type="button" className="btn-secondary !px-3 !py-1.5 text-xs" onClick={onDescartar}>Descartar</button>
      </div>
    </div>
  );
}
