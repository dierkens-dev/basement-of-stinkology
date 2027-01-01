// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import {
  FOCUSABLE_SELECTOR,
  getVisibleFocusables,
  isFocusableElement,
} from "../../src/utils/focusable.util";

function stubRect(element: Element, width: number, height: number): void {
  Object.defineProperty(element, "getBoundingClientRect", {
    configurable: true,
    value: () => ({
      x: 0,
      y: 0,
      width,
      height,
      top: 0,
      left: 0,
      right: width,
      bottom: height,
      toJSON: () => ({}),
    }),
  });
}

function button(testId: string): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.dataset.test = testId;
  stubRect(element, 10, 10);
  return element;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("focusable util", () => {
  it("exposes the shared focusable selector", () => {
    expect(FOCUSABLE_SELECTOR).toContain("a[href]");
    expect(FOCUSABLE_SELECTOR).toContain("button:not([disabled])");
    expect(FOCUSABLE_SELECTOR).toContain(
      'input:not([disabled]):not([type="hidden"])',
    );
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])');
  });

  it("includes visible focusable controls and excludes backdrop descendants", () => {
    const root = document.createElement("div");
    const visible = button("visible");
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    const backdropButton = button("backdrop");
    backdrop.append(backdropButton);
    root.append(visible, backdrop);
    document.body.append(root);

    expect(isFocusableElement(visible)).toBe(true);
    expect(isFocusableElement(backdropButton)).toBe(false);
    expect(getVisibleFocusables(root)).toEqual([visible]);
  });

  it("excludes display none, visibility hidden, and zero-size controls", () => {
    const root = document.createElement("div");
    const hiddenDisplay = button("display");
    hiddenDisplay.style.display = "none";
    const hiddenVisibility = button("visibility");
    hiddenVisibility.style.visibility = "hidden";
    const zeroWidth = button("zero-width");
    stubRect(zeroWidth, 0, 10);
    const zeroHeight = button("zero-height");
    stubRect(zeroHeight, 10, 0);
    const visible = button("visible");
    root.append(
      hiddenDisplay,
      hiddenVisibility,
      zeroWidth,
      zeroHeight,
      visible,
    );
    document.body.append(root);

    expect(isFocusableElement(hiddenDisplay)).toBe(false);
    expect(isFocusableElement(hiddenVisibility)).toBe(false);
    expect(isFocusableElement(zeroWidth)).toBe(false);
    expect(isFocusableElement(zeroHeight)).toBe(false);
    expect(getVisibleFocusables(root)).toEqual([visible]);
  });
});
