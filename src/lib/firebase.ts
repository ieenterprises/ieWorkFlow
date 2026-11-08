// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  Firestore,
} from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  projectId: "iefileflow-87306218-73bc1",
  appId: "1:460549901546:web:cbe9dac181e0b704909b93",
  storageBucket: "iefileflow-87306218-73bc1.firebasestorage.app",
  apiKey: "AIzaSyAUaFp1qiGfmpnW7rf5LiLyHntRfMxHjxs",
  authDomain: "iefileflow-87306218-73bc1.firebaseapp.com",
  measurementId: "",
  messagingSenderId: "460549901546",
};

// Initialize Firebase app singleton
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

// Initialize Firestore with modern multi-tab persistence
let db: Firestore;

try {
  db = initializeFirestore(app, {
    localCache:
      typeof window !== "undefined"
        ? persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          })
        : memoryLocalCache(),
  });
} catch (e) {
  // If already initialized (e.g. Next.js Hot Module Replacement / Fast Refresh)
  db = getFirestore(app);
}

export { app, auth, db };
