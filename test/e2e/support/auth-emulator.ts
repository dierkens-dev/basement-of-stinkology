import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type TenantAwareAuth } from "firebase-admin/auth";
import {
  CREDENTIAL_USER_KEYS,
  E2E_PASSWORD,
  TEST_USERS,
} from "./fixtures-data";
import { loadRuntime } from "./runtime";

const PROJECT_ID = "basement-of-stinkology";

function ensureAdminApp(emulatorHost: string) {
  process.env.FIREBASE_AUTH_EMULATOR_HOST = emulatorHost;
  if (getApps().length === 0) {
    initializeApp({ projectId: PROJECT_ID });
  }
}

export async function createEmulatorTenant(emulatorHost: string) {
  ensureAdminApp(emulatorHost);
  const tenant = await getAuth()
    .tenantManager()
    .createTenant({
      displayName: "E2E",
      emailSignInConfig: { enabled: true, passwordRequired: false },
    });
  return tenant.tenantId;
}

let tenantAuth: TenantAwareAuth | undefined;

export function getTenantAuth(): TenantAwareAuth {
  if (!tenantAuth) {
    const runtime = loadRuntime();
    ensureAdminApp(runtime.authEmulatorHost);
    tenantAuth = getAuth().tenantManager().authForTenant(runtime.tenantId);
  }
  return tenantAuth;
}

export async function seedAuthUsers() {
  const auth = getTenantAuth();
  for (const key of CREDENTIAL_USER_KEYS) {
    const user = TEST_USERS[key];
    try {
      await auth.getUserByEmail(user.email);
      await auth.updateUser((await auth.getUserByEmail(user.email)).uid, {
        password: E2E_PASSWORD,
        emailVerified: user.emailVerified,
      });
    } catch {
      await auth.createUser({
        email: user.email,
        password: E2E_PASSWORD,
        emailVerified: user.emailVerified,
      });
    }
  }
}

export async function resetAuthUsers() {
  const auth = getTenantAuth();
  const list = await auth.listUsers(1000);
  const uids = list.users.map((user) => user.uid);
  if (uids.length > 0) {
    await auth.deleteUsers(uids);
  }
  await seedAuthUsers();
}

export async function getEmulatorUser(email: string) {
  return getTenantAuth().getUserByEmail(email);
}
