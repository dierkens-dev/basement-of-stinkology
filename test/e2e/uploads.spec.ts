import crypto from "node:crypto";
import { PIXEL_PNG } from "./fixtures/pixel";
import { getDb } from "./support/db";
import { TEST_EVENTS, TEST_USERS } from "./support/fixtures-data";
import { getObject, listObjects } from "./support/gcs";
import { expect, test, waitForHydration } from "./support/test";

const md5 = crypto.createHash("md5").update(PIXEL_PNG).digest("hex");

test("avatar upload stores object and updates URL", async ({ harness }) => {
  const { page } = await harness.asUser("viewer");
  await page.goto("/users/me/profile");
  await waitForHydration(page);
  await page.locator('[data-cy="profile-upload-avatar-link"]').click();
  await page.waitForURL((url) =>
    url.pathname.endsWith("/users/me/profile/upload-avatar"),
  );
  await page.locator('input[type="file"]').setInputFiles({
    name: "avatar.png",
    mimeType: "image/png",
    buffer: PIXEL_PNG,
  });
  await page.getByRole("button", { name: "Upload" }).click();
  await page.waitForURL((url) => url.pathname === "/users/me/profile");

  const db = getDb();
  const user = (
    await db.query('select avatar from "User" where id = $1', [
      TEST_USERS.viewer.id,
    ])
  ).rows[0] as { avatar: string | null };
  const expectedPath = `users/${TEST_USERS.viewer.id}/${md5}`;
  expect(user.avatar).toBe(
    `https://storage.googleapis.com/bos-e2e-assets/${expectedPath}`,
  );
  const object = await getObject(expectedPath);
  expect(object.status).toBe(200);
  expect(object.contentType).toContain("image/png");
  expect(object.buffer.equals(PIXEL_PNG)).toBe(true);
});

test("backdrop upload stores object and updates URL", async ({ harness }) => {
  const { page } = await harness.asUser("editor");
  await page.goto(`/events/${TEST_EVENTS.active.slug}`);
  await waitForHydration(page);
  await page
    .locator(`a[href="/events/${TEST_EVENTS.active.slug}/upload-backdrop"]`)
    .click();
  await page.waitForURL((url) =>
    url.pathname.endsWith(`/events/${TEST_EVENTS.active.slug}/upload-backdrop`),
  );
  await page.locator('input[type="file"]').setInputFiles({
    name: "backdrop.png",
    mimeType: "image/png",
    buffer: PIXEL_PNG,
  });
  await page.getByRole("button", { name: "Upload" }).click();
  await page.waitForURL(
    (url) => url.pathname === `/events/${TEST_EVENTS.active.slug}`,
  );

  const db = getDb();
  const event = (
    await db.query('select "backdropUrl" from "Event" where id = $1', [
      TEST_EVENTS.active.id,
    ])
  ).rows[0] as { backdropUrl: string | null };
  const expectedPath = `events/${TEST_EVENTS.active.slug}/${md5}`;
  expect(event.backdropUrl).toBe(
    `https://storage.googleapis.com/bos-e2e-assets/${expectedPath}`,
  );
  await waitForHydration(page);
  await expect
    .poll(async () => page.locator("div.hero").getAttribute("style"))
    .toContain(event.backdropUrl ?? "");
  const object = await getObject(expectedPath);
  expect(object.status).toBe(200);
  expect(object.contentType).toContain("image/png");
  expect(object.buffer.equals(PIXEL_PNG)).toBe(true);
});

test("invalid upload media type is rejected without object or DB change", async ({
  harness,
}) => {
  const { context } = await harness.asUser("viewer");
  const response = await context.request.post("/api/users/me/avatar", {
    multipart: {
      file: {
        name: "note.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("x"),
      },
    },
  });
  expect(response.status()).toBe(400);
  const body = (await response.json()) as {
    data?: { file?: string };
  };
  expect(body.data?.file).toBe('Unsupported media type "text/plain".');

  const db = getDb();
  const user = (
    await db.query('select avatar from "User" where id = $1', [
      TEST_USERS.viewer.id,
    ])
  ).rows[0] as { avatar: string | null };
  expect(user.avatar).toBeNull();
  expect(await listObjects()).toEqual([]);
});
