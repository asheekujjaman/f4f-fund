import { getApps, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { firebaseConfig, isConfigured, toLoginEmail } from './firebase-config';

export const app = isConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
// Local cache keeps the site fast and reduces Firestore reads (stays well inside the free Spark plan)
export const db = app
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  : null;

/**
 * Allows Super Admin to create a member login account directly from the website
 * without signing out of their own session, using an isolated secondary FirebaseApp.
 */
export async function provisionAuthUser(usernameOrEmail: string, password: string): Promise<string> {
  if (!isConfigured) throw new Error('Firebase is not configured');
  const email = toLoginEmail(usernameOrEmail);
  const existing = getApps().find((a) => a.name === 'provisioning');
  const secondary = existing ?? initializeApp(firebaseConfig, 'provisioning');
  const secondaryAuth = getAuth(secondary);
  try {
    await createUserWithEmailAndPassword(secondaryAuth, email, password);
    return email;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}
