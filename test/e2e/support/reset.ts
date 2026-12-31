import { resetAuthUsers } from "./auth-emulator";
import { resetDatabase } from "./db";
import { resetBucketObjects } from "./gcs";
import { resetWiremockJournal } from "./wiremock";

export async function resetState() {
  await resetDatabase();
  await resetAuthUsers();
  await resetWiremockJournal();
  await resetBucketObjects();
}
