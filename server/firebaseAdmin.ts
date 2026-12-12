import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadProjectId(): string {
  const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json is missing on the server.');
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured in firebase-applet-config.json.');
  }
  return parsed.projectId;
}

function getFirebaseAdminApp() {
  if (getApps().length > 0) {
    return getApp();
  }
  const projectId = loadProjectId();
  return initializeApp({ projectId });
}

export async function verifyFirebaseBearerToken(
  authorizationHeader: string | undefined
): Promise<DecodedIdToken> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    throw new Error('MISSING_TOKEN');
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new Error('MISSING_TOKEN');
  }

  const app = getFirebaseAdminApp();
  return getAuth(app).verifyIdToken(token);
}
