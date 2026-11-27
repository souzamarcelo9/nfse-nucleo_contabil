"use client";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AuthContext";
import EmpresaForm from "@/components/EmpresaForm";
import { Alerta, Titulo } from "@/components/ui";

export default function NovaEmpresa() {
  const { escritorioId, ehAdmin } = useApp(); const router = useRouter();
  if (!ehAdmin || !escritorioId) return <Alerta tom="aviso">Só administradores cadastram empresas.</Alerta>;
  return (<><Titulo titulo="Nova empresa emissora" sub="Depois de cadastrar, importe o certificado digital A1." /><EmpresaForm eid={escritorioId} onSalvo={(id) => router.push(`/empresas/${id}`)} /></>);
}
