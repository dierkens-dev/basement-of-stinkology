import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { invariant } from "~/utils/invariant";
import { resolveFirebaseAuthEmulatorHost } from "~/utils/loopback-url.util";

if (getApps().length === 0) {
  const emulator = resolveFirebaseAuthEmulatorHost();
  initializeApp(
    emulator
      ? { projectId: "basement-of-stinkology" }
      : {
          projectId: "basement-of-stinkology",
          credential: applicationDefault(),
        },
  );
}

invariant(process.env.BOS_TENANT_ID, "BOS_TENANT_ID should be set");

export const adminAuth = getAuth()
  .tenantManager()
  .authForTenant(process.env.BOS_TENANT_ID);
