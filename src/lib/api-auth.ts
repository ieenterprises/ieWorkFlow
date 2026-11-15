import { NextRequest, NextResponse } from "next/server";
import { auth, db } from "@/lib/firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDoc, getDocs, query, updateDoc, where } from "firebase/firestore";
import type { Business } from "@/lib/types";
import crypto from "crypto";

let serverAuthPromise: Promise<any> | null = null;

/**
 * Ensures the server-side Firebase Client SDK is signed in with the system service account
 * so Firestore rules allow reads/writes on behalf of authenticated API requests.
 */
export async function ensureServerAuth() {
  if (auth.currentUser) return auth.currentUser;
  if (!serverAuthPromise) {
    const serviceEmail = process.env.IEWORKFLOW_SERVICE_EMAIL || "api-agent-service@ieworkflow.internal";
    const servicePassword = process.env.IEWORKFLOW_SERVICE_PASSWORD || "IeWorkflow_Agent_2026!";
    serverAuthPromise = signInWithEmailAndPassword(auth, serviceEmail, servicePassword)
      .then((cred) => {
        return cred.user;
      })
      .catch((err) => {
        serverAuthPromise = null;
        console.warn("[API Auth] Service auth warning:", err.message);
        return null;
      });
  }
  return serverAuthPromise;
}

export interface ApiAuthContext {
  authenticated: boolean;
  businessId?: string;
  businessName?: string;
  business?: Business;
  error?: string;
  status?: number;
}

/**
 * Generate a cryptographically secure Single API Key for ieWorkFlow.
 */
export function generateApiKey(): string {
  const randomBytes = crypto.randomBytes(24).toString("hex");
  return `iewf_live_${randomBytes}`;
}

/**
 * Authenticates an incoming Next.js API Request against the single API Key.
 * Supports:
 *   - Header: 'x-api-key': 'iewf_live_...'
 *   - Header: 'Authorization': 'Bearer iewf_live_...'
 *   - Query: '?apiKey=iewf_live_...'
 */
export async function authenticateApiRequest(req: NextRequest): Promise<ApiAuthContext> {
  const headerKey = req.headers.get("x-api-key");
  const authHeader = req.headers.get("authorization");
  const bearerKey = authHeader?.toLowerCase().startsWith("bearer ")
    ? authHeader.substring(7).trim()
    : null;
  const searchKey = req.nextUrl.searchParams.get("apiKey");

  const providedKey = (headerKey || bearerKey || searchKey || "").trim();

  if (!providedKey) {
    return {
      authenticated: false,
      status: 401,
      error: "Missing API Key. Pass your key in the 'x-api-key' header or 'Authorization: Bearer <key>'.",
    };
  }

  // Ensure server is authenticated with Firestore
  await ensureServerAuth();

  // 1. Check environment variable override if configured
  const envKey = process.env.IEWORKFLOW_API_KEY?.trim();
  if (envKey && providedKey === envKey) {
    // Attempt to find default or first business in Firestore
    try {
      const q = query(collection(db, "businesses"));
      const snap = await getDocs(q);
      const firstBiz = !snap.empty ? (snap.docs[0].data() as Business) : null;
      return {
        authenticated: true,
        businessId: firstBiz?.id || "default_business",
        businessName: firstBiz?.name || "ieWorkFlow Business",
        business: firstBiz || undefined,
      };
    } catch (_) {
      return {
        authenticated: true,
        businessId: "default_business",
        businessName: "ieWorkFlow Business",
      };
    }
  }

  // 2. Query Firestore businesses collection for matching apiKey
  try {
    const q = query(collection(db, "businesses"), where("apiKey", "==", providedKey));
    const snap = await getDocs(q);

    if (snap.empty) {
      return {
        authenticated: false,
        status: 401,
        error: "Invalid API Key. Please verify your key in Settings > API & AI Agent Integrations.",
      };
    }

    const docSnap = snap.docs[0];
    const bizData = docSnap.data() as Business;

    return {
      authenticated: true,
      businessId: docSnap.id,
      businessName: bizData.name || "Business",
      business: { ...bizData, id: docSnap.id },
    };
  } catch (error: any) {
    console.error("API Auth Verification Error:", error);
    return {
      authenticated: false,
      status: 500,
      error: error.message || "Failed to authenticate API Key against database.",
    };
  }
}

/**
 * Retrieves the current API key for a business or generates one if not yet created.
 */
export async function getOrCreateBusinessApiKey(businessId: string): Promise<string> {
  await ensureServerAuth();
  const docRef = doc(db, "businesses", businessId);
  const snap = await getDoc(docRef);

  if (!snap.exists()) {
    throw new Error(`Business with ID ${businessId} not found.`);
  }

  const data = snap.data() as Business;
  if (data.apiKey && data.apiKey.trim().length > 0) {
    return data.apiKey;
  }

  const newKey = generateApiKey();
  await updateDoc(docRef, {
    apiKey: newKey,
    apiKeyCreatedAt: new Date().toISOString(),
  });

  return newKey;
}

/**
 * Rotates / regenerates a new API key for the business.
 */
export async function rotateBusinessApiKey(businessId: string): Promise<string> {
  await ensureServerAuth();
  const docRef = doc(db, "businesses", businessId);
  const newKey = generateApiKey();
  await updateDoc(docRef, {
    apiKey: newKey,
    apiKeyCreatedAt: new Date().toISOString(),
  });
  return newKey;
}

/**
 * Helper to respond with JSON errors easily.
 */
export function unauthorizedResponse(errorMsg: string, status = 401) {
  return NextResponse.json(
    {
      success: false,
      error: errorMsg,
      timestamp: new Date().toISOString(),
    },
    { status }
  );
}
