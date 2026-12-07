"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { mascaraCep } from "@/lib/formatos";
import { Campo } from "@/components/ui";
import { MUNICIPIOS_IBGE } from "@/lib/nfse/municipios-ibge";
import type { EnderecoTomador } from "@/lib/nfse/types";

/** Campos de endereço do tomador (os mesmos que aparecem na NFS-e). Preenche a partir do CEP. */
export function EnderecoCampos({ valor, onChange, onErro }: { valor: EnderecoTomador; onChange: (e: EnderecoTomador) => void; onErro?: (m: string) => void }) {
  const [buscando, setBuscando] = useState(false);
  const set = (k: keyof EnderecoTomador, v: string) => onChange({ ...valor, [k]: v });
  async function buscarCep() {
    const cep = valor.cep.replace(/\D/g, ""); if (cep.length !== 8) return;
    setBuscando(true);
    try {
      const r = await api(`/api/consulta/cep?cep=${cep}`);
      const cod = r.codigoMunicipio || Object.entries(MUNICIPIOS_IBGE).find(([, [n, u]]) => u === r.uf && n.toLowerCase() === String(r.municipio).toLowerCase())?.[0] || valor.codigoMunicipio;
      onChange({ ...valor, cep, logradouro: r.logradouro || valor.logradouro, bairro: r.bairro || valor.bairro, municipio: r.municipio || valor.municipio, uf: r.uf || valor.uf, codigoMunicipio: cod || "" });
    } catch (e: any) { onErro?.(e.message); } finally { setBuscando(false); }
  }
  return (
    <div className="grid grid-cols-6 gap-3">
      <Campo rotulo="CEP" className="col-span-2"><input className="input" inputMode="numeric" placeholder={buscando ? "Buscando…" : ""} value={mascaraCep(valor.cep)} onBlur={buscarCep} onChange={(e) => set("cep", e.target.value.replace(/\D/g, "").slice(0, 8))} /></Campo>
      <Campo rotulo="Logradouro" className="col-span-4"><input className="input" maxLength={255} value={valor.logradouro} onChange={(e) => set("logradouro", e.target.value)} /></Campo>
      <Campo rotulo="Número" className="col-span-2"><input className="input" maxLength={60} value={valor.numero} onChange={(e) => set("numero", e.target.value)} /></Campo>
      <Campo rotulo="Complemento" className="col-span-4"><input className="input" maxLength={156} value={valor.complemento} onChange={(e) => set("complemento", e.target.value)} /></Campo>
      <Campo rotulo="Bairro" className="col-span-3"><input className="input" maxLength={60} value={valor.bairro} onChange={(e) => set("bairro", e.target.value)} /></Campo>
      <Campo rotulo="Município" className="col-span-3"><input className="input" maxLength={60} value={valor.municipio} onChange={(e) => set("municipio", e.target.value)} /></Campo>
      <Campo rotulo="UF" className="col-span-2"><input className="input" maxLength={2} value={valor.uf} onChange={(e) => set("uf", e.target.value.toUpperCase())} /></Campo>
      <Campo rotulo="Cód. IBGE do município" className="col-span-4" dica="Preenchido pelo CEP. Obrigatório para o Emissor Nacional."><input className="input" inputMode="numeric" maxLength={7} value={valor.codigoMunicipio} onChange={(e) => set("codigoMunicipio", e.target.value.replace(/\D/g, ""))} /></Campo>
    </div>
  );
}
