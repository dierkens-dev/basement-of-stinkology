// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import Button from "~/components/ui/Button";
import ButtonLink from "~/components/ui/ButtonLink";
import SubmitButton from "~/components/ui/SubmitButton";
import { NuxtLinkStub } from "./support/nuxt-stubs";

describe("UiButton", () => {
  it("renders a native button with default contract and forwarded attrs", () => {
    const wrapper = mount(Button, {
      props: { id: "save", "data-cy": "save-button", "aria-label": "Save" },
      slots: { default: "Save" },
    });
    const button = wrapper.get("button");
    expect(button.attributes("type")).toBe("button");
    expect(button.attributes("id")).toBe("save");
    expect(button.attributes("data-cy")).toBe("save-button");
    expect(button.attributes("aria-label")).toBe("Save");
    expect(button.classes()).toContain("btn");
    expect(button.text()).toBe("Save");
  });

  it.each([
    ["primary", "btn-primary"],
    ["secondary", "btn-secondary"],
    ["accent", "btn-accent"],
    ["success", "btn-success"],
    ["error", "btn-error"],
    ["ghost", "btn-ghost"],
    ["outline", "btn-outline"],
  ] as const)("maps %s variant to %s", (variant, expected) => {
    const wrapper = mount(Button, {
      props: { variant },
      slots: { default: "Go" },
    });
    expect(wrapper.get("button").classes()).toEqual(
      expect.arrayContaining(["btn", expected]),
    );
  });

  it("renders plain variant without any btn tokens and keeps layout classes", () => {
    const layoutClass = "flex w-full min-w-0 items-center gap-2 p-2";
    const wrapper = mount(Button, {
      props: { variant: "plain", class: layoutClass },
      slots: { default: "Row" },
    });
    const button = wrapper.get("button");
    expect(button.classes()).toEqual(layoutClass.split(" "));
    expect(button.classes().some((name) => name.startsWith("btn"))).toBe(false);
    expect(button.classes()).not.toContain("btn-disabled");
    expect(
      button.findAll("span").find((span) => span.text() === "Row")?.classes(),
    ).toContain("contents");
  });

  it("maps size, shape, and block classes", () => {
    const wrapper = mount(Button, {
      props: { size: "sm", shape: "circle" },
      slots: { default: "Icon" },
    });
    expect(wrapper.get("button").classes()).toEqual(
      expect.arrayContaining(["btn", "btn-sm", "btn-circle"]),
    );

    const large = mount(Button, {
      props: { size: "lg" },
      slots: { default: "Big" },
    });
    expect(large.get("button").classes()).toContain("btn-lg");

    const square = mount(Button, {
      props: { shape: "square" },
      slots: { default: "Menu" },
    });
    expect(square.get("button").classes()).toContain("btn-square");

    const block = mount(Button, {
      props: { block: true },
      slots: { default: "Full" },
    });
    expect(block.get("button").classes()).toContain("btn-block");

    const plainBlock = mount(Button, {
      props: { variant: "plain", block: true },
      slots: { default: "Plain full" },
    });
    expect(plainBlock.get("button").classes()).toContain("w-full");
    expect(plainBlock.get("button").classes()).not.toContain("btn-block");
  });

  it("blocks disabled clicks and preserves btn-disabled for styled buttons", async () => {
    const onClick = vi.fn();
    const wrapper = mount(Button, {
      props: { disabled: true, onClick },
      slots: { default: "Disabled" },
    });
    const button = wrapper.get("button");
    expect(button.attributes("disabled")).toBeDefined();
    expect(button.classes()).toContain("btn-disabled");
    await button.trigger("click");
    expect(onClick).not.toHaveBeenCalled();

    const plain = mount(Button, {
      props: { variant: "plain", disabled: true, onClick },
      slots: { default: "Plain disabled" },
    });
    expect(plain.get("button").attributes("disabled")).toBeDefined();
    expect(
      plain
        .get("button")
        .classes()
        .some((name) => name.startsWith("btn")),
    ).toBe(false);
  });

  it("renders loading state with spinner, hidden label, disabled, aria-busy, and default type", async () => {
    const onClick = vi.fn();
    const wrapper = mount(Button, {
      props: { loading: true, onClick },
      slots: { default: "Saving" },
    });
    const button = wrapper.get("button");
    expect(button.attributes("type")).toBe("button");
    expect(button.attributes("disabled")).toBeDefined();
    expect(button.attributes("aria-busy")).toBe("true");
    expect(wrapper.get(".loading-spinner").classes()).toEqual(
      expect.arrayContaining(["loading-spinner", "absolute", "loading"]),
    );
    expect(wrapper.text()).toContain("Saving");
    const label = wrapper
      .findAll("span")
      .find((span) => span.text() === "Saving");
    expect(label?.classes()).toContain("invisible");
    await button.trigger("click");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("calls onClick when enabled", async () => {
    const onClick = vi.fn();
    const wrapper = mount(Button, {
      props: { onClick },
      slots: { default: "Go" },
    });
    await wrapper.get("button").trigger("click");
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("UiSubmitButton", () => {
  it("defaults to type submit and primary variant", () => {
    const wrapper = mount(SubmitButton, { slots: { default: "Submit" } });
    const button = wrapper.get("button");
    expect(button.attributes("type")).toBe("submit");
    expect(button.classes()).toEqual(
      expect.arrayContaining(["btn", "btn-primary"]),
    );
  });

  it("forwards visual props and loading/disabled to UiButton", () => {
    const wrapper = mount(SubmitButton, {
      props: {
        variant: "outline",
        size: "sm",
        shape: "circle",
        block: true,
        loading: true,
        disabled: true,
      },
      slots: { default: "Send" },
    });
    const button = wrapper.get("button");
    expect(button.attributes("type")).toBe("submit");
    expect(button.attributes("disabled")).toBeDefined();
    expect(button.attributes("aria-busy")).toBe("true");
    expect(button.classes()).toEqual(
      expect.arrayContaining([
        "btn",
        "btn-outline",
        "btn-sm",
        "btn-circle",
        "btn-block",
      ]),
    );
  });
});

describe("UiButtonLink", () => {
  it("renders NuxtLink with to, slot, attrs, and button classes", () => {
    const wrapper = mount(ButtonLink, {
      props: {
        to: "/events",
        variant: "primary",
        size: "sm",
        "data-cy": "events-link",
      },
      slots: { default: "Events" },
      global: { components: { NuxtLink: NuxtLinkStub } },
    });
    const link = wrapper.get("a");
    expect(link.attributes("href")).toBe("/events");
    expect(link.attributes("data-cy")).toBe("events-link");
    expect(link.text()).toBe("Events");
    expect(link.classes()).toEqual(
      expect.arrayContaining(["btn", "btn-primary", "btn-sm"]),
    );
    expect(link.attributes("type")).toBeUndefined();
  });

  it("supports plain, shape, and block variants", () => {
    const wrapper = mount(ButtonLink, {
      props: {
        to: "/sin",
        variant: "plain",
        shape: "circle",
        block: true,
        class: "flex p-2",
      },
      slots: { default: "Plain" },
      global: { components: { NuxtLink: NuxtLinkStub } },
    });
    const link = wrapper.get("a");
    expect(link.classes()).toEqual(
      expect.arrayContaining(["flex", "p-2", "w-full"]),
    );
    expect(link.classes().some((name) => name.startsWith("btn"))).toBe(false);
  });
});
