import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type AuthUser = User;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore sync skipped:', errInfo.error);
}

export async function signInWithGmail(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export interface CloudUserMemoryDoc {
  uid: string;
  email?: string;
  displayName?: string;
  nickname?: string;
  roleOrWork?: string;
  mainGoal?: string;
  interests?: string;
  recentMood?: 'neutral' | 'happy' | 'sad' | 'stressed' | 'motivated';
  notes?: string;
}

export async function loadCloudUserMemory(uid: string): Promise<Partial<CloudUserMemoryDoc> | null> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return null;
  }
  const path = `users/${uid}/private/memory`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'memory'));
    if (!snap.exists()) return null;
    return snap.data() as Partial<CloudUserMemoryDoc>;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveCloudUserMemory(
  uid: string,
  payload: Omit<CloudUserMemoryDoc, 'uid'>
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const ref = doc(db, 'users', uid, 'private', 'memory');
  const path = `users/${uid}/private/memory`;

  const sanitized = {
    uid,
    ...(payload.email ? { email: payload.email.slice(0, 160) } : {}),
    ...(payload.displayName ? { displayName: payload.displayName.slice(0, 100) } : {}),
    ...(payload.nickname ? { nickname: payload.nickname.slice(0, 60) } : {}),
    ...(payload.roleOrWork ? { roleOrWork: payload.roleOrWork.slice(0, 120) } : {}),
    ...(payload.mainGoal ? { mainGoal: payload.mainGoal.slice(0, 200) } : {}),
    ...(payload.interests ? { interests: payload.interests.slice(0, 200) } : {}),
    recentMood: payload.recentMood || 'neutral',
    ...(payload.notes ? { notes: payload.notes.slice(0, 400) } : {}),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      await setDoc(ref, {
        ...sanitized,
        createdAt: existingData?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
