import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Ensure sign-in persists across page refreshes
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback to default persistence if browser storage is restricted
});

export function getFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    typeof (err as { code?: unknown })?.code === 'string'
      ? (err as { code: string }).code
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before finishing. Click "Continue with Google" to try again.';
    case 'auth/unauthorized-domain':
      return `This domain (${window.location.hostname}) is not authorized for Firebase Authentication. Add it under Authentication > Settings > Authorized domains in your Firebase console.`;
    case 'auth/network-request-failed':
      return 'Network failure while contacting Google Sign-In. Please check your connection and try again.';
    default: {
      const msg = err instanceof Error ? err.message : String(err);
      return msg || 'Unable to sign in with Google. Please try again.';
    }
  }
}
