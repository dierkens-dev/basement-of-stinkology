import { resolveTmdbBaseUrl } from "~/server/lib/tmdb.server";
import { resolveStorageEmulatorEndpoint } from "~/services/asset-storage.server";
import { resolveMailjetEndpoint } from "~/services/mailjet.server";
import { resolveFirebaseAuthEmulatorHost } from "~/utils/loopback-url.util";

export default defineNitroPlugin(() => {
  resolveFirebaseAuthEmulatorHost();
  resolveTmdbBaseUrl();
  resolveMailjetEndpoint();
  resolveStorageEmulatorEndpoint();
});
