import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'consent' });

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the OAuth access token strictly in JS memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let currentWorkspaceUser: User | null = null;

type AuthListener = (state: { user: User | null; hasToken: boolean }) => void;
const listeners = new Set<AuthListener>();

function notifyListeners() {
  const snapshot = {
    user: currentWorkspaceUser,
    hasToken: Boolean(cachedAccessToken),
  };
  listeners.forEach((fn) => fn(snapshot));
}

let authObserverInitialized = false;

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  authObserverInitialized = true;
  return onAuthStateChanged(auth, (user: User | null) => {
    currentWorkspaceUser = user;
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
    notifyListeners();
  });
};

export const subscribeWorkspaceAuth = (listener: AuthListener): (() => void) => {
  if (!authObserverInitialized) {
    initWorkspaceAuth();
  }
  listeners.add(listener);
  listener({
    user: currentWorkspaceUser,
    hasToken: Boolean(cachedAccessToken),
  });
  return () => {
    listeners.delete(listener);
  };
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Sheets access permission. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    currentWorkspaceUser = result.user;
    notifyListeners();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getCurrentWorkspaceUser = (): User | null => {
  return currentWorkspaceUser;
};

export const logoutWorkspace = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  currentWorkspaceUser = null;
  notifyListeners();
};
