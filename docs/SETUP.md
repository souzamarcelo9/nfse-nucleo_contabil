# Configuração

## 1. Firebase (projeto próprio, separado do Doctor Jads)
1. Console Firebase → novo projeto.
2. **Authentication** → Sign-in method → habilite *E-mail/senha*. Em *Settings → Authorized domains* inclua o domínio da Vercel.
3. **Firestore Database** → criar (modo produção, região `southamerica-east1`).
4. **Project settings → General → Your apps → Web** → copie a config para as variáveis `NEXT_PUBLIC_FIREBASE_*`.
5. **Regras:** `npx firebase-tools deploy --only firestore --project SEU_PROJETO` (usa `firebase.json`).

## 2. Conta de serviço (servidor)
1. Project settings → Service accounts → *Generate new private key* (JSON).
2. No Google Cloud do mesmo projeto: ative **Secret Manager API** e dê à conta de serviço o papel **Secret Manager Admin**
   (cria, lê e apaga os segredos `nfse-cert-*`).
3. Converta o JSON em base64 (`base64 -w0 chave.json`) e use em `FIREBASE_SERVICE_ACCOUNT_BASE64`.
4. `GCP_PROJECT_ID` = id do projeto.

## 3. Vercel
Importe o repositório, framework Next.js, e cadastre as variáveis de `.env.example` (Production e Preview).
As rotas de emissão rodam em Node (não Edge). O plano Hobby limita funções a 10 s; use Pro (60 s) para emissão/cancelamento.

## 4. Primeiro uso
Crie a conta na tela de login → cadastre o escritório → Empresas → Nova empresa → importe o certificado A1 →
Emitir (ambiente **Produção restrita** primeiro). Só mude a empresa para Produção depois de validar com a contabilidade.

## Segurança
- Certificado e senha: somente no Secret Manager; o Firestore guarda titular, CNPJ e validade.
- Notas, contadores e empresas: escrita apenas pelo servidor (regras bloqueiam o cliente). Clientes: escrita por operador/admin.
- Todas as rotas validam o ID token e o papel (admin / operador / leitura) no escritório.
