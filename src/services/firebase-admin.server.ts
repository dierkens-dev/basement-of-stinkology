import admin from "firebase-admin";
import { applicationDefault, getApps } from "firebase-admin/app";
import { invariant } from "~/utils/invariant";

if (getApps().length === 0) {
  admin.initializeApp({
    projectId: "basement-of-stinkology",
    credential: applicationDefault(),
  });
}

invariant(process.env.BOS_TENANT_ID, "BOS_TENANT_ID should be set");

export const adminAuth = admin
  .auth()
  .tenantManager()
  .authForTenant(process.env.BOS_TENANT_ID);
