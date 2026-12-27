import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

export const firebaseConfig = {
  apiKey: 'AIzaSyC0ufsDkglGIXuU8Tj3wg4-yexoI6oxBm4',
  authDomain: 'sabi-3ea84.firebaseapp.com',
  databaseURL: 'https://sabi-3ea84-default-rtdb.firebaseio.com',
  projectId: 'sabi-3ea84',
  storageBucket: 'sabi-3ea84.firebasestorage.app',
  messagingSenderId: '124632688151',
  appId: '1:124632688151:web:b4804b0cc7f301d30d9e52',
  measurementId: 'G-837LHT24Y3',
};

let appInstance: FirebaseApp | null = null;
let dbInstance: Database | null = null;
let authInstance: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return appInstance;
}

export function getRealtimeDb(): Database {
  if (!dbInstance) {
    dbInstance = getDatabase(getFirebaseApp());
  }
  return dbInstance;
}

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  return authInstance;
}
