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

// Prevent benign Firestore offline/reconnect notices from triggering Next.js Dev Console Error overlay
if (typeof window !== "undefined" && !(window as any).__patchedFirestoreOfflineLog) {
  (window as any).__patchedFirestoreOfflineLog = true;
  const origConsoleError = console.error.bind(console);
  console.error = (...args: any[]) => {
    const firstArg = typeof args[0] === "string" ? args[0] : "";
    const joined = args.map((a) => (typeof a === "string" ? a : "")).join(" ");
    if (
      (firstArg.includes("@firebase/firestore") || joined.includes("@firebase/firestore")) &&
      (joined.includes("Could not reach Cloud Firestore backend") ||
        joined.includes("operate in offline mode") ||
        joined.includes("[code=unavailable]"))
    ) {
      console.warn(...args);
      return;
    }
    origConsoleError(...args);
  };
}

// Initialize Firebase app singleton
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

// Initialize Firestore with modern multi-tab persistence + long-polling for network/proxy reliability
let db: Firestore;

try {
  db = initializeFirestore(app, {
    localCache:
      typeof window !== "undefined"
        ? persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          })
        : memoryLocalCache(),
    experimentalForceLongPolling: true,
  });
} catch (e) {
  // If already initialized (e.g. Next.js Hot Module Replacement / Fast Refresh)
  db = getFirestore(app);
}

export { app, auth, db };
