# Núcleo NFS-e — Portal do Contribuinte

Emissor de NFS-e (Padrão Nacional) desacoplado, para escritórios contábeis e suas empresas clientes.
Next.js 15 + Firebase (Auth/Firestore) + Google Secret Manager (certificados A1). Pronto para Vercel.

**Fase 1 (esta entrega):** login, escritório e empresas, certificado A1, configuração fiscal, emissão com a lista nacional de serviços,
cancelamento, PDF (DANFSe), XML, clientes (CRM básico), exportação de XMLs em ZIP.
**Fase 2:** importar XML, relatórios (incluindo IBS/CBS), convite de equipe, CRM ampliado.

## Rodar local
```bash
cp .env.example .env.local   # preencha (veja docs/SETUP.md)
npm install
npm run dev                  # http://localhost:3000
npm test                     # testes da biblioteca fiscal
npm run typecheck && npm run build
```

Veja `docs/SETUP.md` (Firebase, Secret Manager, Vercel) e `docs/ARQUITETURA.md` (como incluir município, provedor, layout ou regime).
