// =============================================================================
// Firebase Configuration — Smart Study Planner
// =============================================================================
// To connect your live Firebase project:
// 1. Go to https://console.firebase.google.com/ and create a project.
// 2. Enable Authentication -> Sign-in method -> Email/Password (and Google).
// 3. Create a Cloud Firestore database (Standard edition, Production mode).
// 4. Register a Web App (</>) in Project Settings and copy your firebaseConfig.
// 5. Replace the placeholder values below with your real project credentials.
//
// NOTE: Firebase Web API keys are public client identifiers (not secret tokens).
// Security is enforced by Authentication + `firestore.rules`.
// Until you replace these values, Smart Study Planner automatically runs in
// full-featured Demo Mode using browser localStorage so you can test everything.
// =============================================================================

export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const RUNTIME_CONFIG_KEY = "ssp_custom_firebase_config";

/**
 * Returns true if a config object looks like a real Firebase config
 * (i.e. not empty and not using placeholder values).
 */
export function isValidFirebaseConfig(cfg) {
  if (!cfg || typeof cfg !== "object") return false;
  const required = ["apiKey", "authDomain", "projectId", "appId"];
  return required.every((key) => {
    const val = String(cfg[key] || "").trim();
    return val.length > 5 && !val.startsWith("YOUR_") && !val.includes("placeholder");
  });
}

/**
 * Loads Firebase config from either `DEFAULT_FIREBASE_CONFIG` or a runtime
 * config saved via the in-app "Connect Firebase" settings modal.
 */
export function getActiveFirebaseConfig() {
  if (isValidFirebaseConfig(DEFAULT_FIREBASE_CONFIG)) {
    return { config: DEFAULT_FIREBASE_CONFIG, source: "file" };
  }
  try {
    const saved = localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (isValidFirebaseConfig(parsed)) {
        return { config: parsed, source: "settings" };
      }
    }
  } catch {
    // Ignore malformed local config
  }
  return { config: null, source: "none" };
}

export function saveRuntimeFirebaseConfig(cfg) {
  if (!isValidFirebaseConfig(cfg)) {
    throw new Error("Please provide valid apiKey, authDomain, projectId, and appId.");
  }
  const clean = {
    apiKey: String(cfg.apiKey).trim(),
    authDomain: String(cfg.authDomain).trim(),
    projectId: String(cfg.projectId).trim(),
    storageBucket: String(cfg.storageBucket || "").trim(),
    messagingSenderId: String(cfg.messagingSenderId || "").trim(),
    appId: String(cfg.appId).trim()
  };
  localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function clearRuntimeFirebaseConfig() {
  localStorage.removeItem(RUNTIME_CONFIG_KEY);
}
