// ============================================================
//  F4F – Firebase configuration
//  1. Firebase Console > Project settings > Your apps > Web app
//  2. Paste your "firebaseConfig" values below.
//  NOTE: These values identify your Firebase project (they are NOT
//  passwords). Access control is enforced by firestore.rules.
//  NO username, email, or password is stored anywhere in code.
// ============================================================

export const firebaseConfig = {
  apiKey: "AIzaSyBMlRKtGlGWEhWvwyunIQaqQ9oCoRslBWM",
  authDomain: "f4f-fund.firebaseapp.com",
  projectId: "f4f-fund",
  storageBucket: "f4f-fund.firebasestorage.app",
  messagingSenderId: "492810833294",
  appId: "1:492810833294:web:06eb19226a89dccd81e8df",
  measurementId: "G-6ZQXGJW162"
};

// Short usernames (without @) are converted to "<username>@<LOGIN_DOMAIN>".
// Full email addresses (e.g. Gmail) also work automatically if they contain "@".
export const LOGIN_DOMAIN = 'f4f.app';

export const isConfigured = !firebaseConfig.apiKey.startsWith('PASTE_');

export function toLoginEmail(usernameOrEmail: string): string {
  const clean = usernameOrEmail.trim().toLowerCase();
  return clean.includes('@') ? clean : `${clean}@${LOGIN_DOMAIN}`;
}
