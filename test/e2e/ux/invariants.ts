import type { Page } from "@playwright/test";
import { FOCUSABLE_SELECTOR } from "../../../src/utils/focusable.util";
import { isTouchTargetSize, rectWithin } from "./geometry";
import {
  MARKER_ATTRIBUTES,
  MARKER_VALUE_SELECTORS,
  TARGET_TEXT_LIMIT,
  describeTarget,
} from "./target";
import type {
  Rect,
  UxInvariantId,
  UxInvariantInput,
  UxLayoutEvidence,
  UxManifestEntry,
  UxTargetDescriptor,
  UxViewportId,
  UxViolation,
} from "./types";

type LayoutEvidenceInput = UxInvariantInput & {
  markerAttributes: readonly string[];
  markerValueSelectors: Readonly<
    Record<string, Readonly<Record<string, string>>>
  >;
  textLimit: number;
};

export async function readLayoutEvidence(
  input: LayoutEvidenceInput,
): Promise<UxLayoutEvidence> {
  const markerAttrs = input.markerAttributes;

  const normalizeText = (value: string) =>
    value.replace(/\s+/g, " ").trim().slice(0, input.textLimit);

  const markerFor = (el: Element): string | undefined => {
    for (const attribute of markerAttrs) {
      const value = el.getAttribute(attribute);
      if (value === null) continue;
      return input.markerValueSelectors[attribute]?.[value] ?? attribute;
    }
    return undefined;
  };

  const pathFor = (el: Element): string => {
    const parts: string[] = [];
    let node: Element | null = el;
    let depth = 0;
    while (node && node !== document.body && depth < 4) {
      const tag = node.tagName.toLowerCase();
      const parent = node.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }
      let index = 1;
      for (
        let sibling = parent.firstElementChild;
        sibling;
        sibling = sibling.nextElementSibling
      ) {
        if (sibling === node) break;
        if (sibling.tagName === node.tagName) index += 1;
      }
      parts.unshift(`${tag}:nth-of-type(${index})`);
      node = parent;
      depth += 1;
    }
    return parts.join(" > ") || el.tagName.toLowerCase();
  };

  const rawBase = (
    el: Element,
  ): Omit<UxTargetDescriptor, "matchIndex" | "matchCount"> => {
    const tag = el.tagName.toLowerCase();
    const dataCy = el.getAttribute("data-cy") ?? undefined;
    const id = el.id || undefined;
    const href =
      tag === "a" ? (el.getAttribute("href") ?? undefined) : undefined;
    const name = el.getAttribute("name") ?? undefined;
    const ariaLabel = el.getAttribute("aria-label") ?? undefined;
    const marker = markerFor(el);
    const text = ["button", "input", "select", "textarea", "summary"].includes(
      tag,
    )
      ? normalizeText(el.textContent ?? "")
      : undefined;
    return {
      tag,
      ...(dataCy ? { dataCy } : {}),
      ...(id ? { id } : {}),
      ...(href ? { href } : {}),
      ...(name ? { name } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(text ? { text } : {}),
      ...(marker ? { marker } : {}),
      path: pathFor(el),
    };
  };

  const keyFor = (
    raw: Omit<UxTargetDescriptor, "matchIndex" | "matchCount">,
  ): string => {
    if (raw.dataCy) return `cy:${raw.dataCy}`;
    if (raw.id) return `id:${raw.id}`;
    if (raw.tag === "a" && raw.href) return `href:${raw.href}`;
    if (raw.marker) return `marker:${raw.marker}`;
    if (
      ["button", "input", "select", "textarea", "summary"].includes(raw.tag)
    ) {
      if (raw.name) return `name:${raw.tag}:${raw.name}`;
      if (raw.ariaLabel) return `aria:${raw.tag}:${raw.ariaLabel}`;
      if (raw.text) return `text:${raw.tag}:${raw.text}`;
    }
    return `path:${raw.path}`;
  };

  const allElements = Array.from(document.querySelectorAll("*"));
  const rawMap = new Map<
    Element,
    Omit<UxTargetDescriptor, "matchIndex" | "matchCount">
  >();
  const keys = new Map<Element, string>();
  const counts = new Map<string, number>();
  for (const el of allElements) {
    const raw = rawBase(el);
    const key = keyFor(raw);
    rawMap.set(el, raw);
    keys.set(el, key);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const running = new Map<string, number>();
  const descriptors = new Map<Element, UxTargetDescriptor>();
  for (const el of allElements) {
    const raw = rawMap.get(el)!;
    const key = keys.get(el)!;
    const matchIndex = running.get(key) ?? 0;
    running.set(key, matchIndex + 1);
    descriptors.set(el, {
      ...raw,
      matchIndex,
      matchCount: counts.get(key) ?? 1,
    });
  }
  const desc = (el: Element): UxTargetDescriptor =>
    descriptors.get(el) ?? {
      ...rawBase(el),
      matchIndex: 0,
      matchCount: 1,
    };

  const rectOf = (el: Element): Rect => {
    const rect = el.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  };
  const visible = (el: Element): boolean => {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = rectOf(el);
    return rect.width > 0 && rect.height > 0;
  };
  const dialog = document.querySelector<HTMLElement>("dialog[open]");
  const dialogOpen = Boolean(dialog && visible(dialog));
  const modalBox =
    dialogOpen && dialog
      ? dialog.querySelector<HTMLElement>(".modal-box")
      : null;
  const modalBoxVisible = Boolean(modalBox && visible(modalBox));
  const inDialog = (el: Element) => Boolean(dialogOpen && dialog?.contains(el));

  const images = Array.from(document.images)
    .filter((img) => visible(img))
    .map((img) => ({
      target: desc(img),
      rect: rectOf(img),
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

  const allVisible = allElements.filter(visible);
  const overflowContributors = allVisible
    .filter((el) => {
      const rect = rectOf(el);
      return rect.x < -1 || rect.x + rect.width > window.innerWidth + 1;
    })
    .map((el) => ({
      target: desc(el),
      rect: rectOf(el),
      declaredScroller: Boolean(el.closest('[data-ux-scroll="horizontal"]')),
    }));

  const modalBoxEvidence =
    modalBoxVisible && modalBox
      ? {
          target: desc(modalBox),
          rect: rectOf(modalBox),
          descendants: Array.from(modalBox.querySelectorAll("*"))
            .filter(visible)
            .map((child) => ({ target: desc(child), rect: rectOf(child) })),
        }
      : null;

  const cards = Array.from(
    document.querySelectorAll<HTMLElement>("[data-ux-card]"),
  )
    .filter(visible)
    .map((card) => ({
      target: desc(card),
      rect: rectOf(card),
      inModal: inDialog(card),
      descendants: Array.from(card.querySelectorAll("*"))
        .filter(visible)
        .map((child) => ({ target: desc(child), rect: rectOf(child) })),
    }));

  const listSet = new Set<Element>([
    ...Array.from(document.querySelectorAll("ul, ol, [role='list']")),
  ]);
  const lists = Array.from(listSet)
    .filter(visible)
    .map((list) => ({
      target: desc(list),
      rect: rectOf(list),
      inModal: inDialog(list),
      rows: Array.from(list.children)
        .filter(visible)
        .map((row) => ({
          target: desc(row),
          rect: rectOf(row),
          descendants: Array.from(row.querySelectorAll("*"))
            .filter(visible)
            .map((child) => ({ target: desc(child), rect: rectOf(child) })),
        })),
    }));

  const nestedScroll = allVisible
    .filter((el) => {
      if (el.scrollWidth <= el.clientWidth + 1) return false;
      const overflowX = getComputedStyle(el).overflowX;
      return overflowX === "auto" || overflowX === "scroll";
    })
    .map((el) => ({
      target: desc(el),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      declaredScroller:
        el.matches('[data-ux-scroll="horizontal"]') ||
        Boolean(el.closest('[data-ux-scroll="horizontal"]')),
      inModal: inDialog(el),
    }));

  const interactiveSelector =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"])';
  const hasFixedAncestor = (el: Element): boolean => {
    let node: Element | null = el;
    while (node && node !== document.documentElement) {
      const position = getComputedStyle(node).position;
      if (position === "fixed" || position === "sticky") return true;
      node = node.parentElement;
    }
    return false;
  };
  const interactive = Array.from(
    document.querySelectorAll<HTMLElement>(interactiveSelector),
  )
    .filter(visible)
    .map((el) => {
      const label =
        el.tagName === "INPUT" ? el.closest<HTMLElement>("label") : null;
      const effective = label ?? el;
      const rect = rectOf(effective);
      return {
        target: desc(el),
        rect,
        fixed: hasFixedAncestor(el),
        declaredScroller: Boolean(el.closest('[data-ux-scroll="horizontal"]')),
        exemptTouch:
          el.tagName === "A" &&
          getComputedStyle(el).display === "inline" &&
          Boolean(el.closest("p, footer")),
        inModal: inDialog(el),
        inDrawer: Boolean(el.closest(".drawer-side, .drawer-overlay")),
      };
    });

  let drawerEvidence: UxLayoutEvidence["drawer"] = null;
  const drawerToggle =
    document.querySelector<HTMLInputElement>("#main-nav-drawer");
  const drawerSide = document.querySelector<HTMLElement>(".drawer-side");
  if (drawerToggle?.checked && drawerSide && visible(drawerSide)) {
    const panelRect = rectOf(drawerSide);
    drawerSide.scrollTop = drawerSide.scrollHeight;
    const signOut = drawerSide.querySelector<HTMLElement>(
      '[data-cy="sign-out-mobile"]',
    );
    drawerEvidence = {
      panel: { target: desc(drawerSide), rect: panelRect },
      signOut:
        signOut && visible(signOut)
          ? { target: desc(signOut), rect: rectOf(signOut) }
          : null,
    };
  }

  window.scrollTo(0, 0);
  const fixedHeaderEl = Array.from(
    document.querySelectorAll<HTMLElement>("[data-ux-fixed-header]"),
  ).find(visible);
  const fixedHeader = fixedHeaderEl
    ? { target: desc(fixedHeaderEl), rect: rectOf(fixedHeaderEl) }
    : null;
  const mainWrapper = Array.from(
    document.querySelectorAll<HTMLElement>("[data-ux-main-content]"),
  ).find(visible);
  const mainChild = mainWrapper
    ? (Array.from(mainWrapper.children).find((child) => {
        if (!visible(child)) return false;
        const position = getComputedStyle(child).position;
        return position !== "fixed" && position !== "sticky";
      }) ?? null)
    : null;
  const mainContent = mainChild
    ? { target: desc(mainChild), rect: rectOf(mainChild) }
    : null;

  const fixedActions: UxLayoutEvidence["fixedActions"] = [];
  if (!dialogOpen) {
    const markerEls = Array.from(
      document.querySelectorAll<HTMLElement>("[data-ux-fixed-actions]"),
    );
    const controls = new Set<Element>();
    for (const marker of markerEls) {
      if (visible(marker) && marker.matches(interactiveSelector)) {
        controls.add(marker);
      }
      for (const child of Array.from(
        marker.querySelectorAll<Element>(interactiveSelector),
      )) {
        if (visible(child)) controls.add(child);
      }
    }
    if (controls.size > 0) {
      window.scrollTo(
        0,
        Math.max(
          0,
          Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight,
          ) - window.innerHeight,
        ),
      );
    }
    const meaningfulSelector =
      "a, button, iframe, table, tr, td, th, h1, h2, h3, h4, h5, h6, p, img, input, select, textarea, summary";
    for (const control of controls) {
      const rect = rectOf(control);
      const inset = Math.min(8, rect.width / 4, rect.height / 4);
      const points = [
        { x: rect.x + inset, y: rect.y + inset },
        { x: rect.x + rect.width - inset, y: rect.y + inset },
        { x: rect.x + rect.width - inset, y: rect.y + rect.height - inset },
        { x: rect.x + inset, y: rect.y + rect.height - inset },
        { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      ].map((point) => {
        const underlyingTargets: UxTargetDescriptor[] = [];
        const stack = document.elementsFromPoint(point.x, point.y);
        for (const hit of stack) {
          if (!(hit instanceof HTMLElement)) continue;
          if (
            hit.closest("[data-ux-fixed-actions]") ||
            hit.closest("[data-ux-fixed-header]") ||
            hit.closest(".drawer-side") ||
            hit.closest(".drawer-overlay")
          ) {
            continue;
          }
          if (
            hit === document.documentElement ||
            hit === document.body ||
            hit.id === "__nuxt"
          ) {
            continue;
          }
          const directText = Array.from(hit.childNodes).some(
            (node) => node.nodeType === 3 && Boolean(node.textContent?.trim()),
          );
          if (hit.matches(meaningfulSelector) || directText) {
            underlyingTargets.push(desc(hit));
            break;
          }
        }
        return { ...point, underlyingTargets };
      });
      fixedActions.push({ target: desc(control), rect, points });
    }
  }

  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    documentScrollWidth: document.documentElement.scrollWidth,
    overflowContributors,
    modalBox: modalBoxEvidence,
    cards,
    lists,
    nestedScroll,
    fixedHeader,
    mainContent,
    fixedActions,
    interactive,
    images,
    drawer: drawerEvidence,
  };
}

function makeViolation(
  input: UxInvariantInput,
  invariant: UxInvariantId,
  target: string,
  message: string,
): UxViolation {
  return {
    entryId: input.entryId,
    viewportId: input.viewportId,
    invariant,
    target,
    message,
  };
}

function horizontalOutside(inner: Rect, outer: Rect, tolerance = 1): boolean {
  return (
    inner.x < outer.x - tolerance ||
    inner.x + inner.width > outer.x + outer.width + tolerance
  );
}

export function evaluateLayoutEvidence(
  evidence: UxLayoutEvidence,
  input: UxInvariantInput,
): UxViolation[] {
  const violations: UxViolation[] = [];
  const viewportRect: Rect = {
    x: 0,
    y: 0,
    width: evidence.viewport.width,
    height: evidence.viewport.height,
  };
  const inScope = (item: { inModal: boolean }) =>
    input.modal ? item.inModal : !item.inModal;

  if (evidence.documentScrollWidth > evidence.viewport.width + 1) {
    const contributors = evidence.overflowContributors.filter(
      (item) => !item.declaredScroller,
    );
    if (contributors.length === 0) {
      violations.push(
        makeViolation(
          input,
          "page-overflow",
          "document",
          `document scrollWidth ${evidence.documentScrollWidth} exceeds viewport ${evidence.viewport.width}`,
        ),
      );
    } else {
      for (const contributor of contributors) {
        violations.push(
          makeViolation(
            input,
            "page-overflow",
            describeTarget(contributor.target),
            `element extends beyond viewport ${evidence.viewport.width}`,
          ),
        );
      }
    }
  }

  if (evidence.modalBox) {
    const box = evidence.modalBox.rect;
    for (const child of evidence.modalBox.descendants) {
      if (horizontalOutside(child.rect, box, 1)) {
        violations.push(
          makeViolation(
            input,
            "container-bounds",
            describeTarget(child.target),
            "modal child extends outside modal-box",
          ),
        );
      }
    }
  }

  for (const card of evidence.cards) {
    if (!inScope(card)) continue;
    for (const child of card.descendants) {
      if (!rectWithin(child.rect, card.rect, 1)) {
        violations.push(
          makeViolation(
            input,
            "container-bounds",
            describeTarget(child.target),
            "card child extends outside card bounds",
          ),
        );
      }
    }
  }

  for (const list of evidence.lists) {
    if (!inScope(list)) continue;
    for (const row of list.rows) {
      if (horizontalOutside(row.rect, list.rect, 1)) {
        violations.push(
          makeViolation(
            input,
            "container-bounds",
            describeTarget(row.target),
            "list row extends outside list width",
          ),
        );
      }
      for (const child of row.descendants) {
        if (horizontalOutside(child.rect, list.rect, 1)) {
          violations.push(
            makeViolation(
              input,
              "container-bounds",
              describeTarget(child.target),
              "list row descendant extends outside list width",
            ),
          );
        }
      }
    }
  }

  for (const item of evidence.nestedScroll) {
    if (!inScope(item)) continue;
    if (item.declaredScroller) continue;
    violations.push(
      makeViolation(
        input,
        "nested-horizontal-scroll",
        describeTarget(item.target),
        `scrollWidth ${item.scrollWidth} exceeds clientWidth ${item.clientWidth}`,
      ),
    );
  }

  for (const item of evidence.interactive) {
    if (!inScope(item)) continue;
    if (!item.declaredScroller) {
      if (item.fixed && !item.inDrawer) {
        if (!rectWithin(item.rect, viewportRect, 1)) {
          violations.push(
            makeViolation(
              input,
              "viewport-bounds",
              describeTarget(item.target),
              "fixed interactive element is outside viewport",
            ),
          );
        }
      } else if (horizontalOutside(item.rect, viewportRect, 1)) {
        violations.push(
          makeViolation(
            input,
            "viewport-bounds",
            describeTarget(item.target),
            "interactive element extends beyond viewport width",
          ),
        );
      }
    }
    if (!item.exemptTouch && !isTouchTargetSize(item.rect)) {
      violations.push(
        makeViolation(
          input,
          "touch-target",
          describeTarget(item.target),
          `touch target ${Math.round(item.rect.width)}x${Math.round(item.rect.height)} is below 44x44`,
        ),
      );
    }
  }

  if (evidence.fixedHeader && evidence.mainContent) {
    const headerBottom =
      evidence.fixedHeader.rect.y + evidence.fixedHeader.rect.height;
    if (evidence.mainContent.rect.y < headerBottom - 1) {
      violations.push(
        makeViolation(
          input,
          "header-clearance",
          describeTarget(evidence.fixedHeader.target),
          `main content ${describeTarget(evidence.mainContent.target)} top ${evidence.mainContent.rect.y} is above header bottom ${headerBottom}`,
        ),
      );
    }
  }

  if (evidence.drawer) {
    if (!rectWithin(evidence.drawer.panel.rect, viewportRect, 1)) {
      violations.push(
        makeViolation(
          input,
          "viewport-bounds",
          describeTarget(evidence.drawer.panel.target),
          "drawer panel is outside viewport",
        ),
      );
    }
    if (!evidence.drawer.signOut) {
      violations.push(
        makeViolation(
          input,
          "viewport-bounds",
          '[data-cy="sign-out-mobile"]',
          "drawer sign-out control is missing",
        ),
      );
    } else if (!rectWithin(evidence.drawer.signOut.rect, viewportRect, 1)) {
      violations.push(
        makeViolation(
          input,
          "viewport-bounds",
          describeTarget(evidence.drawer.signOut.target),
          "drawer sign-out control is outside viewport after scrolling",
        ),
      );
    }
  }

  if (!input.modal) {
    for (const action of evidence.fixedActions) {
      const point = action.points.find(
        (sample) => sample.underlyingTargets.length > 0,
      );
      if (point) {
        violations.push(
          makeViolation(
            input,
            "fixed-action-clearance",
            describeTarget(action.target),
            `fixed action overlaps ${describeTarget(point.underlyingTargets[0]!)}`,
          ),
        );
      }
    }
  }

  for (const image of evidence.images) {
    if (
      intersectsViewport(image.rect, evidence.viewport) &&
      (!image.complete || image.naturalWidth <= 0)
    ) {
      violations.push(
        makeViolation(
          input,
          "images-assets",
          describeTarget(image.target),
          "visible image failed to load",
        ),
      );
    }
  }

  return violations;
}

function intersectsViewport(
  rect: Rect,
  viewport: { width: number; height: number },
): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.y + rect.height > 0 &&
    rect.y < viewport.height &&
    rect.x + rect.width > 0 &&
    rect.x < viewport.width
  );
}

export async function collectPageInvariants(
  page: Page,
  input: UxInvariantInput,
): Promise<UxViolation[]> {
  const evidence = await page.evaluate(
    readLayoutEvidence as unknown as (
      arg: LayoutEvidenceInput,
    ) => UxLayoutEvidence,
    {
      ...input,
      markerAttributes: [...MARKER_ATTRIBUTES],
      markerValueSelectors: MARKER_VALUE_SELECTORS,
      textLimit: TARGET_TEXT_LIMIT,
    },
  );
  return evaluateLayoutEvidence(evidence as UxLayoutEvidence, input);
}

export async function collectHiddenHoverViolations(
  page: Page,
  input: UxInvariantInput,
): Promise<UxViolation[]> {
  if (!input.hasTouch) return [];
  const targets = await page.evaluate(() => {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>("[data-ux-card]"),
    ).filter((card) => {
      const rect = card.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    const markers = Array.from(
      document.querySelectorAll<HTMLElement>("[data-ux-hover-only]"),
    );
    const total = markers.length;
    const hidden: Array<{
      tag: string;
      marker: string;
      path: string;
      matchIndex: number;
      matchCount: number;
    }> = [];
    markers.forEach((marker, index) => {
      const card = marker.closest("[data-ux-card]");
      if (!card || !cards.includes(card)) return;
      const style = getComputedStyle(marker);
      const rect = marker.getBoundingClientRect();
      if (
        style.display === "none" ||
        marker.getClientRects().length === 0 ||
        rect.width === 0 ||
        rect.height === 0
      ) {
        let depth = 0;
        let node: Element | null = marker;
        const parts: string[] = [];
        while (node && node !== document.body && depth < 4) {
          const tag = node.tagName.toLowerCase();
          const parent = node.parentElement;
          if (!parent) {
            parts.unshift(tag);
            break;
          }
          let nth = 1;
          for (
            let sibling = parent.firstElementChild;
            sibling;
            sibling = sibling.nextElementSibling
          ) {
            if (sibling === node) break;
            if (sibling.tagName === node.tagName) nth += 1;
          }
          parts.unshift(`${tag}:nth-of-type(${nth})`);
          node = parent;
          depth += 1;
        }
        hidden.push({
          tag: marker.tagName.toLowerCase(),
          marker: "data-ux-hover-only",
          path: parts.join(" > "),
          matchIndex: index,
          matchCount: total,
        });
      }
    });
    return hidden;
  });
  return targets.map((raw) =>
    makeViolation(
      input,
      "touch-target",
      describeTarget({
        ...raw,
        matchIndex: raw.matchIndex,
        matchCount: raw.matchCount,
      }),
      "hover-only control hidden on touch layout",
    ),
  );
}

export async function collectDialogInvariants(
  page: Page,
  entry: Pick<UxManifestEntry, "id" | "closeTo" | "requiredContent">,
  viewportId: UxViewportId,
): Promise<{ violations: UxViolation[]; routeLoadFailed: boolean }> {
  const violations: UxViolation[] = [];
  const input: UxInvariantInput = {
    entryId: entry.id,
    viewportId,
    hasTouch: false,
    modal: true,
  };
  const initial = await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>("dialog[open]");
    const box = dialog?.querySelector<HTMLElement>(".modal-box") ?? null;
    const visible = (el: HTMLElement | null) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const dialogVisible = visible(dialog);
    const boxVisible = visible(box);
    const active = document.activeElement;
    const activeInside = Boolean(
      dialogVisible &&
      active &&
      dialog?.contains(active) &&
      !active.closest(".modal-backdrop"),
    );
    return { dialogVisible, boxVisible, activeInside };
  });

  if (!initial.dialogVisible || !initial.boxVisible) {
    return {
      violations: [
        makeViolation(
          input,
          "route-load",
          ".modal-box",
          "modal dialog or modal-box is missing",
        ),
      ],
      routeLoadFailed: true,
    };
  }

  const contentIssues = await waitForRequiredContent(
    page,
    entry,
    viewportId,
    "dialog[open]",
  );
  if (contentIssues.length > 0) {
    return { violations: contentIssues, routeLoadFailed: true };
  }

  const focusables = await page
    .locator(
      `dialog[open] :is(${FOCUSABLE_SELECTOR}):not(.modal-backdrop, .modal-backdrop *)`,
    )
    .filter({ visible: true })
    .count();

  if (!initial.activeInside) {
    violations.push(
      makeViolation(
        input,
        "dialog-focus-escape",
        "initial-focus",
        "focus is not inside the dialog content on open",
      ),
    );
  }

  const assertFocusInside = () =>
    page.evaluate(() => {
      const dialog = document.querySelector<HTMLElement>("dialog[open]");
      const active = document.activeElement;
      return Boolean(
        dialog &&
        active &&
        dialog.contains(active) &&
        !active.closest(".modal-backdrop"),
      );
    });

  const tabSteps = focusables + 1;
  for (let index = 0; index < tabSteps; index += 1) {
    await page.keyboard.press("Tab");
    if (!(await assertFocusInside())) {
      violations.push(
        makeViolation(
          input,
          "dialog-focus-escape",
          "tab-forward",
          "Tab escaped the open dialog",
        ),
      );
      break;
    }
  }
  for (let index = 0; index < tabSteps; index += 1) {
    await page.keyboard.press("Shift+Tab");
    if (!(await assertFocusInside())) {
      violations.push(
        makeViolation(
          input,
          "dialog-focus-escape",
          "tab-backward",
          "Shift+Tab escaped the open dialog",
        ),
      );
      break;
    }
  }

  await page.keyboard.press("Escape");
  let escapeOk = true;
  if (entry.closeTo) {
    try {
      await page.waitForURL((url) => url.pathname === entry.closeTo, {
        timeout: 5000,
      });
    } catch {
      escapeOk = false;
    }
  }
  try {
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), {
      timeout: 5000,
    });
  } catch {
    escapeOk = false;
  }
  if (!escapeOk) {
    violations.push(
      makeViolation(
        input,
        "dialog-focus-escape",
        "escape-close",
        "Escape did not close and navigate the dialog",
      ),
    );
  }

  return { violations, routeLoadFailed: false };
}

export async function waitForRequiredContent(
  page: Page,
  entry: Pick<UxManifestEntry, "id" | "requiredContent">,
  viewportId: UxViewportId,
  rootSelector = "body",
): Promise<UxViolation[]> {
  const violations: UxViolation[] = [];
  const input: UxInvariantInput = {
    entryId: entry.id,
    viewportId,
    hasTouch: false,
    modal: false,
  };
  const root = page.locator(rootSelector);
  for (const required of entry.requiredContent) {
    const locator = root.locator(required.selector).first();
    try {
      await locator.waitFor({ state: "visible", timeout: 5000 });
    } catch {
      violations.push(
        makeViolation(
          input,
          "route-load",
          required.selector,
          `required content missing: ${required.selector}`,
        ),
      );
      continue;
    }
    if (required.text !== undefined) {
      const actual = (await locator.innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();
      const expected = required.text;
      const matched = required.exact
        ? actual === expected
        : actual.includes(expected);
      if (!matched) {
        violations.push(
          makeViolation(
            input,
            "route-load",
            required.selector,
            `required text missing for ${required.selector}: expected "${expected}"`,
          ),
        );
      }
    }
  }
  return violations;
}

export function statusViolation(
  entry: Pick<UxManifestEntry, "id" | "expectedStatus">,
  viewportId: UxViewportId,
  actualStatus: number,
): UxViolation | null {
  const expected = entry.expectedStatus ?? 200;
  if (actualStatus === expected) return null;
  return {
    entryId: entry.id,
    viewportId,
    invariant: "route-load",
    target: "document",
    message: `expected document status ${expected}, got ${actualStatus}`,
  };
}

export async function waitForVisibleImages(page: Page): Promise<void> {
  await page
    .waitForFunction(
      () => {
        const intersects = (img: HTMLImageElement) => {
          const rect = img.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.bottom > 0 &&
            rect.top < window.innerHeight &&
            rect.right > 0 &&
            rect.left < window.innerWidth
          );
        };
        return Array.from(document.images)
          .filter(intersects)
          .every((img) => img.complete);
      },
      { timeout: 5000 },
    )
    .catch(() => undefined);
}
