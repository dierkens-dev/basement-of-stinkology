import { expect, test, waitForHydration } from "./support/test";
import {
  collectDialogInvariants,
  collectHiddenHoverViolations,
  collectPageInvariants,
  statusViolation,
  waitForRequiredContent,
  waitForVisibleImages,
} from "./ux/invariants";
import { navigateEntry } from "./ux/navigation";

const viewport = { width: 320, height: 568 };

test("reports simulated #347 modal list overflow and nested scroll", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: true },
  });
  await page.setContent(`
    <style>
      html, body { margin: 0; }
      dialog { display: block; position: fixed; inset: 0; width: 320px; height: 568px; }
      .modal-box { width: 320px; height: 200px; position: relative; }
      ul { width: 3234px; padding: 0; margin: 0; list-style: none; }
      li { width: 3226px; }
      button[data-cy="simulated-347-result"] { width: 3226px; height: 40px; }
      [data-cy="simulated-347-nested"] { width: 100px; overflow-x: auto; }
      [data-cy="simulated-347-nested"] div { width: 300px; height: 10px; }
    </style>
    <dialog open class="modal modal-open">
      <div class="modal-box">
        <ul>
          <li><button data-cy="simulated-347-result" type="button">Fake Search Movie</button></li>
        </ul>
        <div data-cy="simulated-347-nested"><div></div></div>
      </div>
    </dialog>
  `);
  const violations = await collectPageInvariants(page, {
    entryId: "simulated-347",
    viewportId: "320x568",
    hasTouch: true,
    modal: true,
  });
  expect(
    violations.some(
      (violation) =>
        violation.invariant === "container-bounds" &&
        violation.target.includes("simulated-347-result"),
    ),
  ).toBe(true);
  expect(
    violations.some(
      (violation) =>
        violation.invariant === "nested-horizontal-scroll" &&
        violation.target.includes("simulated-347-nested"),
    ),
  ).toBe(true);
});

test("reports simulated #359 new badge overflow", async ({ harness }) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: true },
  });
  await page.setContent(`
    <style>
      html, body { margin: 0; }
      [data-ux-card] { position: relative; width: 160px; height: 100px; margin-left: 40px; background: #eee; }
      [data-cy="movie-new-badge"] { position: absolute; top: 0; right: -200px; width: 40px; height: 20px; background: red; color: white; }
    </style>
    <div data-ux-card>
      <span data-cy="movie-new-badge">new</span>
    </div>
  `);
  const violations = await collectPageInvariants(page, {
    entryId: "simulated-359",
    viewportId: "320x568",
    hasTouch: true,
    modal: false,
  });
  expect(
    violations.some(
      (violation) =>
        ["container-bounds", "page-overflow", "viewport-bounds"].includes(
          violation.invariant,
        ) && violation.target.includes("movie-new-badge"),
    ),
  ).toBe(true);
});

test("enforces 44px standalone targets and inline exemptions", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: true },
  });
  await page.setContent(`
    <style>
      html, body { margin: 0; }
      button { padding: 0; border: 0; }
    </style>
    <button data-cy="ux-too-small" type="button" style="width:43px;height:43px">x</button>
    <button data-cy="ux-exact" type="button" style="width:44px;height:44px">x</button>
    <p><a data-cy="ux-prose-link" href="#" style="display:inline">prose</a></p>
    <footer><a data-cy="ux-footer-link" href="#" style="display:inline">footer</a></footer>
    <nav><a data-cy="ux-nav-link" href="#" style="display:inline">nav</a></nav>
    <div><a data-cy="ux-div-link" href="#" style="display:inline">div</a></div>
    <a data-cy="ux-standalone-link" href="#" style="display:inline-block;width:20px;height:20px">standalone</a>
  `);
  const violations = await collectPageInvariants(page, {
    entryId: "simulated-touch",
    viewportId: "320x568",
    hasTouch: true,
    modal: false,
  });
  const touchTargets = violations
    .filter((violation) => violation.invariant === "touch-target")
    .map((violation) => violation.target);
  expect(touchTargets.some((target) => target.includes("ux-too-small"))).toBe(
    true,
  );
  expect(
    touchTargets.some((target) => target.includes("ux-standalone-link")),
  ).toBe(true);
  expect(touchTargets.some((target) => target.includes("ux-nav-link"))).toBe(
    true,
  );
  expect(touchTargets.some((target) => target.includes("ux-div-link"))).toBe(
    true,
  );
  expect(touchTargets.some((target) => target.includes("ux-exact"))).toBe(
    false,
  );
  expect(touchTargets.some((target) => target.includes("ux-prose-link"))).toBe(
    false,
  );
  expect(touchTargets.some((target) => target.includes("ux-footer-link"))).toBe(
    false,
  );
});

test("reports hidden hover-only controls on touch layouts", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: true },
  });
  await page.setContent(`
    <div data-ux-card style="width:100px;height:100px">
      <div data-ux-hover-only style="display:none"><a href="#">Edit</a></div>
    </div>
  `);
  const touch = await collectHiddenHoverViolations(page, {
    entryId: "simulated-hover",
    viewportId: "320x568",
    hasTouch: true,
    modal: false,
  });
  expect(touch).toHaveLength(1);
  expect(touch[0]).toMatchObject({
    invariant: "touch-target",
    target: "[data-ux-hover-only]",
    message: "hover-only control hidden on touch layout",
  });
  expect(
    await collectHiddenHoverViolations(page, {
      entryId: "simulated-hover",
      viewportId: "320x568",
      hasTouch: false,
      modal: false,
    }),
  ).toEqual([]);
  await page.evaluate(() => {
    const marker = document.querySelector<HTMLElement>("[data-ux-hover-only]");
    if (marker) marker.style.display = "flex";
  });
  expect(
    await collectHiddenHoverViolations(page, {
      entryId: "simulated-hover",
      viewportId: "320x568",
      hasTouch: true,
      modal: false,
    }),
  ).toEqual([]);
});

test("reports drawer horizontal overflow and skips vertical fixed-edge checks", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: false },
  });
  await page.setContent(`
    <style>
      html, body { margin: 0; }
      #main-nav-drawer { display: none; }
      .drawer-side { position: fixed; top: 0; left: 0; width: 320px; height: 100px; background: #eee; overflow: hidden; }
      .drawer-side a, .drawer-side button { position: fixed; width: 44px; height: 44px; padding: 0; border: 0; }
    </style>
    <input id="main-nav-drawer" type="checkbox" checked />
    <div class="drawer-side">
      <a data-cy="sign-out-mobile" href="/signout" style="left:0;top:0">Sign Out</a>
      <button data-cy="drawer-horizontal-overflow" type="button" style="left:300px;top:0">H</button>
      <button data-cy="drawer-vertical-offscreen" type="button" style="left:0;top:600px">V</button>
    </div>
  `);
  const violations = await collectPageInvariants(page, {
    entryId: "simulated-drawer",
    viewportId: "320x568",
    hasTouch: false,
    modal: false,
  });
  expect(
    violations.some(
      (violation) =>
        violation.invariant === "viewport-bounds" &&
        violation.target === '[data-cy="drawer-horizontal-overflow"]',
    ),
  ).toBe(true);
  expect(
    violations.some(
      (violation) =>
        violation.invariant === "viewport-bounds" &&
        violation.target === '[data-cy="drawer-vertical-offscreen"]',
    ),
  ).toBe(false);
});

test("collects self-marked fixed actions, ignores excluded chrome, and skips modals", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: false },
  });
  await page.setContent(`
    <style>
      html, body { margin: 0; height: 2000px; }
      [data-ux-fixed-actions] { position: fixed; right: 8px; bottom: 8px; width: 48px; height: 48px; z-index: 10; background: #000; color: #fff; }
    </style>
    <a data-ux-fixed-actions href="/fixed-action">Add</a>
    <div data-cy="content-under" style="position:fixed;right:8px;bottom:8px;width:48px;height:48px;background:#eee;z-index:1">
      <a href="/content-link">Content</a>
    </div>
  `);
  const overlapping = await collectPageInvariants(page, {
    entryId: "simulated-fixed",
    viewportId: "320x568",
    hasTouch: false,
    modal: false,
  });
  expect(
    overlapping.some(
      (violation) =>
        violation.invariant === "fixed-action-clearance" &&
        violation.target === 'a[href="/fixed-action"]',
    ),
  ).toBe(true);

  await page.setContent(`
    <style>
      html, body { margin: 0; height: 2000px; }
      [data-ux-fixed-actions] { position: fixed; right: 8px; bottom: 8px; width: 48px; height: 48px; z-index: 10; background: #000; color: #fff; }
      [data-ux-fixed-header] { position: fixed; right: 8px; bottom: 8px; width: 48px; height: 48px; background: #fff; }
      .drawer-side { position: fixed; right: 8px; bottom: 8px; width: 48px; height: 48px; background: #ddd; }
      [data-ux-fixed-actions][data-other] { right: 8px; bottom: 8px; }
    </style>
    <a data-ux-fixed-actions href="/fixed-action">Add</a>
    <div data-ux-fixed-header><a href="/header-link" style="display:block;width:100%;height:100%">Header</a></div>
    <div class="drawer-side"><span>Drawer</span></div>
    <a data-ux-fixed-actions data-other href="/other-fixed">Other</a>
  `);
  const excluded = await collectPageInvariants(page, {
    entryId: "simulated-fixed-excluded",
    viewportId: "320x568",
    hasTouch: false,
    modal: false,
  });
  expect(
    excluded.some(
      (violation) => violation.invariant === "fixed-action-clearance",
    ),
  ).toBe(false);

  await page.setContent(`
    <style>
      html, body { margin: 0; height: 2000px; }
      [data-ux-fixed-actions] { position: fixed; right: 8px; bottom: 8px; width: 48px; height: 48px; z-index: 10; background: #000; color: #fff; }
      dialog { display: block; position: fixed; inset: 0; width: 320px; height: 568px; }
      .modal-box { width: 300px; height: 200px; }
    </style>
    <a data-ux-fixed-actions href="/fixed-action">Add</a>
    <div data-cy="content-under" style="position:fixed;right:8px;bottom:8px;width:48px;height:48px;background:#eee;z-index:1">
      <a href="/content-link">Content</a>
    </div>
    <dialog open><div class="modal-box"><h2>Modal</h2></div></dialog>
  `);
  const modal = await collectPageInvariants(page, {
    entryId: "simulated-fixed-modal",
    viewportId: "320x568",
    hasTouch: false,
    modal: true,
  });
  expect(
    modal.some((violation) => violation.invariant === "fixed-action-clearance"),
  ).toBe(false);
});

test("scrolls to top before measuring header clearance", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: false },
  });
  await page.setContent(`
    <style>
      html, body { margin: 0; }
      [data-ux-fixed-header] { position: fixed; top: 0; left: 0; right: 0; height: 64px; background: #000; }
      [data-ux-main-content] { padding-top: 64px; }
      .tall { height: 2000px; }
    </style>
    <div data-ux-fixed-header></div>
    <div data-ux-main-content><div class="tall">Content</div></div>
  `);
  await page.evaluate(() => window.scrollTo(0, 1800));
  const clear = await collectPageInvariants(page, {
    entryId: "simulated-header",
    viewportId: "320x568",
    hasTouch: false,
    modal: false,
  });
  expect(
    clear.some((violation) => violation.invariant === "header-clearance"),
  ).toBe(false);

  await page.setContent(`
    <style>
      html, body { margin: 0; }
      [data-ux-fixed-header] { position: fixed; top: 0; left: 0; right: 0; height: 64px; background: #000; }
      [data-ux-main-content] { padding-top: 10px; }
    </style>
    <div data-ux-fixed-header></div>
    <div data-ux-main-content><div>Content</div></div>
  `);
  const blocked = await collectPageInvariants(page, {
    entryId: "simulated-header",
    viewportId: "320x568",
    hasTouch: false,
    modal: false,
  });
  expect(
    blocked.some(
      (violation) =>
        violation.invariant === "header-clearance" &&
        violation.target === "[data-ux-fixed-header]",
    ),
  ).toBe(true);
});

test("ignores offscreen images and reports visible broken images", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: false },
  });
  await page.setContent(`
    <style>html, body { margin: 0; }</style>
    <img data-cy="ux-offscreen-image" style="position:absolute;top:2000px;width:10px;height:10px">
    <img data-cy="ux-visible-valid" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" style="width:10px;height:10px">
    <img data-cy="ux-broken-visible" style="width:10px;height:10px">
  `);
  await waitForVisibleImages(page);
  const violations = await collectPageInvariants(page, {
    entryId: "simulated-images",
    viewportId: "320x568",
    hasTouch: false,
    modal: false,
  });
  const imageTargets = violations
    .filter((violation) => violation.invariant === "images-assets")
    .map((violation) => violation.target);
  expect(imageTargets).toContain('[data-cy="ux-broken-visible"]');
  expect(imageTargets).not.toContain('[data-cy="ux-offscreen-image"]');
  expect(imageTargets).not.toContain('[data-cy="ux-visible-valid"]');
});

test("forces a full load for hash navigation", async ({ harness }) => {
  const { page } = await harness.asUser("viewer");
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  const response = await navigateEntry(
    page,
    "/users/me/watch-list#66666666-6666-4666-8666-666666666662",
  );
  expect(response?.status()).toBe(200);
  await waitForHydration(page);
  await expect(page.locator('[data-cy="movie-new-badge"]')).toBeVisible();
});

test("reports missing modal content and status mismatches without throwing", async ({
  harness,
}) => {
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: false },
  });
  await page.setContent(
    '<dialog open class="modal modal-open"><h2>Missing box</h2></dialog>',
  );
  const content = await waitForRequiredContent(
    page,
    { id: "negative", requiredContent: [{ selector: ".modal-box" }] },
    "320x568",
  );
  expect(
    content.some((violation) => violation.invariant === "route-load"),
  ).toBe(true);
  const dialog = await collectDialogInvariants(
    page,
    {
      id: "negative",
      closeTo: "/",
      requiredContent: [{ selector: ".modal-box" }],
    },
    "320x568",
  );
  expect(dialog.routeLoadFailed).toBe(true);
  expect(dialog.violations).toHaveLength(1);
  expect(dialog.violations[0]).toMatchObject({
    invariant: "route-load",
    target: ".modal-box",
  });
  expect(
    dialog.violations.some(
      (violation) => violation.invariant === "dialog-focus-escape",
    ),
  ).toBe(false);
  await page.setContent(
    '<dialog open class="modal modal-open"><div class="modal-box"><h2>Incomplete</h2></div></dialog>',
  );
  const missingContent = await collectDialogInvariants(
    page,
    {
      id: "negative",
      closeTo: "/",
      requiredContent: [{ selector: ".modal-box h2", text: "Expected" }],
    },
    "320x568",
  );
  expect(missingContent.routeLoadFailed).toBe(true);
  expect(missingContent.violations).toHaveLength(1);
  expect(missingContent.violations[0]).toMatchObject({
    invariant: "route-load",
    target: ".modal-box h2",
  });
  expect(missingContent.violations[0]?.message).toContain(
    'expected "Expected"',
  );
  expect(
    missingContent.violations.some(
      (violation) => violation.invariant === "dialog-focus-escape",
    ),
  ).toBe(false);
  const missingSelector = await collectDialogInvariants(
    page,
    {
      id: "negative",
      closeTo: "/",
      requiredContent: [{ selector: ".modal-box .missing-control" }],
    },
    "320x568",
  );
  expect(missingSelector.routeLoadFailed).toBe(true);
  expect(missingSelector.violations).toHaveLength(1);
  expect(missingSelector.violations[0]).toMatchObject({
    invariant: "route-load",
    target: ".modal-box .missing-control",
  });
  expect(
    missingSelector.violations.some(
      (violation) => violation.invariant === "dialog-focus-escape",
    ),
  ).toBe(false);
  const status = statusViolation(
    { id: "x", expectedStatus: 200 },
    "320x568",
    500,
  );
  expect(status).toMatchObject({
    entryId: "x",
    viewportId: "320x568",
    invariant: "route-load",
    target: "document",
  });
  expect(status?.message).toContain("200");
  expect(status?.message).toContain("500");
});
