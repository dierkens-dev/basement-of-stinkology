import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { invariant } from "~/utils/invariant";
import { resolveFirebaseAuthEmulatorHost } from "~/utils/loopback-url.util";

invariant(
  process.env.BOS_FIREBASE_API_KEY,
  "BOS_FIREBASE_API_KEY should be set",
);

invariant(
  process.env.BOS_FIREBASE_AUTH_DOMAIN,
  "BOS_FIREBASE_AUTH_DOMAIN should be set",
);

const app =
  getApps().length === 0
    ? initializeApp({
        apiKey: process.env.BOS_FIREBASE_API_KEY,
        authDomain: process.env.BOS_FIREBASE_AUTH_DOMAIN,
      })
    : getApp();

const auth = getAuth(app);

invariant(process.env.BOS_TENANT_ID, "BOS_TENANT_ID should be set");

auth.tenantId = process.env.BOS_TENANT_ID;

const emulator = resolveFirebaseAuthEmulatorHost();
if (emulator) {
  connectAuthEmulator(auth, emulator.url, { disableWarnings: true });
}

export { auth };
