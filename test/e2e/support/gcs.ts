import { loadRuntime } from "./runtime";

export async function resetBucketObjects() {
  const runtime = loadRuntime();
  const list = await fetch(
    `${runtime.gcsUrl}/storage/v1/b/${encodeURIComponent(runtime.bucketName)}/o`,
  );
  if (list.status === 404) return;
  if (!list.ok) {
    throw new Error(`GCS list failed: ${list.status}`);
  }
  const payload = (await list.json()) as {
    items?: Array<{ name?: string }>;
  };
  for (const item of payload.items ?? []) {
    if (!item.name) continue;
    const response = await fetch(
      `${runtime.gcsUrl}/storage/v1/b/${encodeURIComponent(runtime.bucketName)}/o/${encodeURIComponent(item.name)}`,
      { method: "DELETE" },
    );
    if (!response.ok && response.status !== 404) {
      throw new Error(`GCS delete failed for ${item.name}: ${response.status}`);
    }
  }
}

export async function listObjects() {
  const runtime = loadRuntime();
  const response = await fetch(
    `${runtime.gcsUrl}/storage/v1/b/${encodeURIComponent(runtime.bucketName)}/o`,
  );
  if (response.status === 404) return [];
  if (!response.ok) {
    throw new Error(`GCS list failed: ${response.status}`);
  }
  const payload = (await response.json()) as {
    items?: Array<{ name?: string }>;
  };
  return (payload.items ?? []).flatMap((item) =>
    item.name ? [item.name] : [],
  );
}

export async function getObject(name: string) {
  const runtime = loadRuntime();
  const response = await fetch(
    `${runtime.gcsUrl}/storage/v1/b/${encodeURIComponent(runtime.bucketName)}/o/${encodeURIComponent(name)}?alt=media`,
  );
  return {
    status: response.status,
    contentType: response.headers.get("content-type"),
    buffer: Buffer.from(await response.arrayBuffer()),
  };
}
