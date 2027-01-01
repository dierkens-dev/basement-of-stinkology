import type { Page } from "@playwright/test";
import { expect, test, waitForHydration } from "./support/test";

const signInLinks = ["/password-reset", "/sign-in-with-email", "/install"];
const AUTH_ROUTES: Array<{
  route: string;
  links: string[];
  inputs: number;
  groups: number;
  gap: boolean;
}> = [
  { route: "/sign-in", links: signInLinks, inputs: 2, groups: 2, gap: true },
  {
    route: "/sign-in?error=CredentialsSignin",
    links: signInLinks,
    inputs: 2,
    groups: 2,
    gap: true,
  },
  { route: "/sign-up", links: ["/sign-in"], inputs: 0, groups: 0, gap: false },
  {
    route: "/password-reset",
    links: ["/sign-in"],
    inputs: 1,
    groups: 0,
    gap: true,
  },
  {
    route: "/sign-in-with-email",
    links: ["/sign-in", "/password-reset"],
    inputs: 1,
    groups: 1,
    gap: true,
  },
  {
    route: "/password-update?oobCode=test",
    links: [],
    inputs: 1,
    groups: 0,
    gap: false,
  },
  {
    route: "/email-verified",
    links: ["/sign-in"],
    inputs: 0,
    groups: 0,
    gap: false,
  },
];

async function assertAuthLayout(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });

  for (const expected of AUTH_ROUTES) {
    const { route } = expected;
    const response = await page.goto(route);
    expect(response?.status(), `${route} status`).toBeLessThan(400);
    await waitForHydration(page);

    const layout = await page.evaluate(() => {
      const viewportWidth = window.innerWidth;
      const card = document.querySelector<HTMLElement>(".card");
      if (!card) return { missingCard: true as const };

      const cardRect = card.getBoundingClientRect();
      const body = card.querySelector<HTMLElement>(".card-body");
      const bodyStyle = body ? getComputedStyle(body) : null;
      const contentWidth =
        body && bodyStyle
          ? body.getBoundingClientRect().width -
            parseFloat(bodyStyle.paddingLeft) -
            parseFloat(bodyStyle.paddingRight)
          : 0;

      const visibleInputs = Array.from(
        card.querySelectorAll<HTMLInputElement>("input:not([type=hidden])"),
      )
        .filter((input) => input.getClientRects().length > 0)
        .map((input) => {
          const rect = input.getBoundingClientRect();
          return { x: rect.x, width: rect.width };
        });

      const anchors = Array.from(
        card.querySelectorAll<HTMLAnchorElement>("a"),
      ).map((link) => {
        const rect = link.getBoundingClientRect();
        const style = getComputedStyle(link);
        const classes = Array.from(link.classList);
        return {
          href: link.getAttribute("href") ?? "",
          classes,
          isButton: classes.includes("btn"),
          x: rect.x,
          right: rect.right,
          height: rect.height,
          lineHeight: parseFloat(style.lineHeight),
          clientRects: link.getClientRects().length,
          scrollWidth: link.scrollWidth,
          clientWidth: link.clientWidth,
        };
      });

      const separatorGroups = Array.from(
        card.querySelectorAll<HTMLElement>("span.inline-flex"),
      )
        .filter((group) => group.textContent?.trim().startsWith("or"))
        .map((group) => {
          const rect = group.getBoundingClientRect();
          return {
            hasLink: Boolean(group.querySelector("a")),
            x: rect.x,
            right: rect.right,
            clientRects: group.getClientRects().length,
            scrollWidth: group.scrollWidth,
            clientWidth: group.clientWidth,
          };
        });

      const orphanSeparators = Array.from(
        card.querySelectorAll<HTMLElement>("span, div, p"),
      ).filter((element) => {
        if (element.children.length > 0) return false;
        if (element.textContent?.trim() !== "or") return false;
        const group = element.closest<HTMLElement>("span.inline-flex");
        return !group || !group.querySelector("a");
      }).length;

      const actions = card.querySelector<HTMLElement>(".card-actions");
      let submitToLinksGap: number | null = null;
      if (actions) {
        const button = actions.querySelector<HTMLElement>("button");
        const linkBlock = actions.querySelector<HTMLElement>("div.flex");
        if (button && linkBlock) {
          const buttonRect = button.getBoundingClientRect();
          const linkRect = linkBlock.getBoundingClientRect();
          submitToLinksGap = linkRect.top - buttonRect.bottom;
        }
      }

      return {
        missingCard: false as const,
        viewportWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        card: { x: cardRect.x, right: cardRect.right },
        contentWidth,
        visibleInputs,
        anchors,
        separatorGroups,
        orphanSeparators,
        submitToLinksGap,
      };
    });

    expect(layout.missingCard, `${route} card exists`).toBe(false);
    if (layout.missingCard) continue;

    expect(
      layout.documentScrollWidth,
      `${route} horizontal overflow`,
    ).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.card.x, `${route} left gutter`).toBeGreaterThanOrEqual(12);
    expect(layout.card.right, `${route} right gutter`).toBeLessThanOrEqual(
      layout.viewportWidth - 12,
    );
    expect(layout.visibleInputs).toHaveLength(expected.inputs);
    expect(layout.separatorGroups).toHaveLength(expected.groups);

    for (const input of layout.visibleInputs) {
      expect(input.width, `${route} input width`).toBeGreaterThanOrEqual(
        layout.contentWidth - 2,
      );
      expect(input.x, `${route} input left`).toBeGreaterThanOrEqual(
        layout.card.x,
      );
      expect(input.x + input.width, `${route} input right`).toBeLessThanOrEqual(
        layout.card.right,
      );
    }

    for (const href of expected.links) {
      expect(
        layout.anchors.some((anchor) => anchor.href === href),
        `${route} expected link ${href}`,
      ).toBe(true);
    }

    for (const link of layout.anchors) {
      expect(link.x, `${route} link ${link.href} left`).toBeGreaterThanOrEqual(
        layout.card.x,
      );
      expect(
        link.right,
        `${route} link ${link.href} right`,
      ).toBeLessThanOrEqual(layout.card.right);
      if (link.isButton) continue;
      expect(link.classes, `${route} link ${link.href} class`).toEqual(
        expect.arrayContaining([
          "link",
          "hover:link-primary",
          "inline-flex",
          "items-center",
          "whitespace-nowrap",
        ]),
      );
      expect(link.clientRects, `${route} link ${link.href} rects`).toBe(1);
      expect(
        link.scrollWidth,
        `${route} link ${link.href} scroll`,
      ).toBeLessThanOrEqual(link.clientWidth + 1);
      expect(
        link.height,
        `${route} link ${link.href} single line height`,
      ).toBeLessThanOrEqual(link.lineHeight * 1.5 + 2);
    }

    for (const group of layout.separatorGroups) {
      expect(group.hasLink, `${route} separator group contains link`).toBe(
        true,
      );
      expect(group.clientRects, `${route} separator group rects`).toBe(1);
      expect(
        group.scrollWidth,
        `${route} separator group scroll`,
      ).toBeLessThanOrEqual(group.clientWidth + 1);
      expect(group.x, `${route} separator group left`).toBeGreaterThanOrEqual(
        layout.card.x,
      );
      expect(group.right, `${route} separator group right`).toBeLessThanOrEqual(
        layout.card.right,
      );
    }

    expect(layout.orphanSeparators, `${route} orphan separators`).toBe(0);

    if (expected.gap) {
      expect(
        layout.submitToLinksGap,
        `${route} submit to links gap`,
      ).not.toBeNull();
      expect(
        layout.submitToLinksGap,
        `${route} submit to links gap`,
      ).toBeGreaterThanOrEqual(8);
    } else if (layout.submitToLinksGap !== null) {
      expect(
        layout.submitToLinksGap,
        `${route} submit to links gap`,
      ).toBeGreaterThanOrEqual(8);
    }
  }
}

test("auth layout fits at 320x568", async ({ harness }) => {
  const { page } = await harness.guest();
  await assertAuthLayout(page, 320, 568);
});

test("auth layout fits at 375x812", async ({ harness }) => {
  const { page } = await harness.guest();
  await assertAuthLayout(page, 375, 812);
});

test("auth layout fits at 768x1024", async ({ harness }) => {
  const { page } = await harness.guest();
  await assertAuthLayout(page, 768, 1024);
});

test("auth layout fits at 1280x800", async ({ harness }) => {
  const { page } = await harness.guest();
  await assertAuthLayout(page, 1280, 800);
});
