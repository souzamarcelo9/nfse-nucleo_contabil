import "server-only";
import { getApps, initializeApp, cert, applicationDefault, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";

/** Inicialização preguiçosa: o build do Next não precisa das credenciais. */
function app(): App {
  const existente = getApps()[0];
  if (existente) return existente;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (b64) {
    const json = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
    return initializeApp({ credential: cert(json), projectId: json.project_id });
  }
  return initializeApp({ credential: applicationDefault() });
}

export const adminAuth = () => getAuth(app());
export const adminDb = () => getFirestore(app());
export { FieldValue, Timestamp };

/** ID do projeto Google Cloud (Secret Manager). */
export function projectId(): string {
  const direto = process.env.GCP_PROJECT_ID;
  if (direto) return direto;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (b64) {
    const id = JSON.parse(Buffer.from(b64, "base64").toString("utf8")).project_id;
    if (id) return id;
  }
  throw new Error("Defina GCP_PROJECT_ID (ou FIREBASE_SERVICE_ACCOUNT_BASE64).");
}
