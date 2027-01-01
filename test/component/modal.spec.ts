// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, onMounted, ref } from "vue";
import Modal from "~/components/ui/Modal";
import ModalActions from "~/components/ui/ModalActions";
import ModalBox from "~/components/ui/ModalBox";
import { NuxtLinkStub } from "./support/nuxt-stubs";

enableAutoUnmount(afterEach);

const globalStubs = { components: { NuxtLink: NuxtLinkStub } };
const layoutRect = {
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  top: 0,
  left: 0,
  right: 10,
  bottom: 10,
  toJSON: () => ({}),
} as DOMRect;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    layoutRect,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

function dispatchKey(key: string, options: KeyboardEventInit = {}) {
  document.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...options,
    }),
  );
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
}

describe("UiModal", () => {
  it("renders the dialog shell, default slot, and backdrop link without forcing a modal box", () => {
    const wrapper = mount(Modal, {
      props: { closeTo: "/events/stinkfest-26" },
      slots: { default: "<p>Modal content</p>" },
      global: globalStubs,
    });
    const dialog = wrapper.get("dialog");
    expect(dialog.classes()).toEqual(
      expect.arrayContaining([
        "modal",
        "modal-open",
        "modal-top",
        "sm:modal-middle",
      ]),
    );
    expect(dialog.attributes("open")).toBeDefined();
    expect(dialog.get("p").text()).toBe("Modal content");
    expect(wrapper.find(".modal-box").exists()).toBe(false);
    const backdrop = wrapper.get(".modal-backdrop a");
    expect(backdrop.attributes("href")).toBe("/events/stinkfest-26");
    expect(backdrop.text()).toBe("Close Modal");
  });

  it("supports custom close label and closed state", async () => {
    const wrapper = mount(Modal, {
      props: { open: false, closeTo: "/x", closeLabel: "Dismiss" },
      global: globalStubs,
    });
    const dialog = wrapper.get("dialog");
    expect(dialog.classes()).not.toContain("modal-open");
    expect(dialog.attributes("open")).toBeUndefined();
    expect(wrapper.get(".modal-backdrop a").text()).toBe("Dismiss");
  });

  it("navigates on Escape when closeTo exists", async () => {
    const navigateTo = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigateTo", navigateTo);
    const wrapper = mount(Modal, {
      props: { closeTo: "/events/stinkfest-26" },
      global: globalStubs,
    });
    dispatchKey("Escape");
    await flushPromises();
    expect(navigateTo).toHaveBeenCalledWith("/events/stinkfest-26");
    wrapper.unmount();
    vi.unstubAllGlobals();
  });

  it("emits close on backdrop click and Escape without closeTo", async () => {
    const navigateTo = vi.fn();
    vi.stubGlobal("navigateTo", navigateTo);
    const wrapper = mount(Modal, { global: globalStubs });
    await wrapper.get(".modal-backdrop button").trigger("click");
    dispatchKey("Escape");
    await flushPromises();
    expect(wrapper.emitted("close")).toHaveLength(2);
    expect(navigateTo).not.toHaveBeenCalled();
    wrapper.unmount();
    vi.unstubAllGlobals();
  });

  it("ignores non-Escape keys and emits close for invalid closeTo or rejected navigation", async () => {
    const navigateTo = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigateTo", navigateTo);
    const valid = mount(Modal, {
      props: { closeTo: "/events/x" },
      global: globalStubs,
    });
    await valid.get("dialog").trigger("keydown", { key: "Enter" });
    expect(navigateTo).not.toHaveBeenCalled();
    expect(valid.emitted("close")).toBeUndefined();
    valid.unmount();

    for (const closeTo of [
      {},
      "",
      "events/x",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
      "/\t\\evil.example",
      { path: "//evil.example" },
      { path: "/\\evil.example" },
      { path: "/\t/evil.example" },
      { path: "/\n/evil.example" },
      { path: "/\r/evil.example" },
      { path: "/\t\\evil.example" },
      { path: "events/x" },
      { path: "" },
    ]) {
      const invalid = mount(Modal, {
        props: { closeTo },
        global: globalStubs,
      });
      dispatchKey("Escape");
      await flushPromises();
      await invalid.get(".modal-backdrop button").trigger("click");
      expect(invalid.emitted("close"), String(closeTo)).toHaveLength(2);
      expect(navigateTo).not.toHaveBeenCalled();
      invalid.unmount();
    }

    for (const closeTo of [{ path: "/events" }, { name: "events" }]) {
      const objectTarget = mount(Modal, {
        props: { closeTo },
        global: globalStubs,
      });
      expect(objectTarget.get(".modal-backdrop a").attributes("href")).toBe(
        "path" in closeTo ? closeTo.path : "#",
      );
      dispatchKey("Escape");
      await flushPromises();
      expect(navigateTo).toHaveBeenCalledWith(closeTo);
      objectTarget.unmount();
    }

    navigateTo.mockRejectedValueOnce(new Error("bad route"));
    const rejected = mount(Modal, {
      props: { closeTo: "/missing" },
      global: globalStubs,
    });
    dispatchKey("Escape");
    await flushPromises();
    expect(rejected.emitted("close")).toHaveLength(1);
    rejected.unmount();
    vi.unstubAllGlobals();
  });

  it("sets dialog semantics and focuses the first content control", async () => {
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { closeTo: "/events" },
      slots: {
        default:
          '<input data-test="first" name="first" /><button type="button" data-test="save">Save</button>',
      },
      global: globalStubs,
    });
    await flushPromises();
    const dialog = wrapper.get("dialog");
    expect(dialog.attributes("role")).toBe("dialog");
    expect(dialog.attributes("aria-modal")).toBe("true");
    expect(dialog.attributes("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(
      wrapper.get('[data-test="first"]').element,
    );
    wrapper.unmount();
  });

  it("focuses and traps the dialog itself when there are no content focusables", async () => {
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { closeTo: "/events" },
      slots: { default: "<p>Missing data</p>" },
      global: globalStubs,
    });
    await flushPromises();
    const dialog = wrapper.get("dialog");
    expect(wrapper.find(".modal-backdrop a").exists()).toBe(true);
    expect(document.activeElement).toBe(dialog.element);
    dispatchKey("Tab");
    await flushPromises();
    expect(document.activeElement).toBe(dialog.element);
    dispatchKey("Tab", { shiftKey: true });
    await flushPromises();
    expect(document.activeElement).toBe(dialog.element);
    wrapper.unmount();
  });

  it("traps Tab and Shift+Tab within dialog content", async () => {
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { closeTo: "/events" },
      slots: {
        default:
          '<input data-test="first" name="first" /><button type="button" data-test="second">Second</button>',
      },
      global: globalStubs,
    });
    await flushPromises();
    const first = wrapper.get('[data-test="first"]').element as HTMLElement;
    const second = wrapper.get('[data-test="second"]').element as HTMLElement;

    second.focus();
    dispatchKey("Tab");
    await flushPromises();
    expect(document.activeElement).toBe(first);

    first.focus();
    dispatchKey("Tab", { shiftKey: true });
    await flushPromises();
    expect(document.activeElement).toBe(second);

    (document.activeElement as HTMLElement | null)?.blur();
    dispatchKey("Tab");
    await flushPromises();
    expect(document.activeElement).toBe(first);
    wrapper.unmount();
  });

  it("does not steal focus already inside dialog content", async () => {
    const FocusedOnMount = defineComponent({
      setup() {
        const input = ref<HTMLInputElement | null>(null);
        onMounted(() => input.value?.focus());
        return () =>
          h("input", {
            ref: input,
            "data-test": "second",
            name: "second",
          });
      },
    });
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { closeTo: "/events" },
      slots: {
        default: () => [
          h("input", { "data-test": "first", name: "first" }),
          h(FocusedOnMount),
        ],
      },
      global: globalStubs,
    });
    await flushPromises();
    expect(document.activeElement).toBe(
      wrapper.get('[data-test="second"]').element,
    );
    wrapper.unmount();
  });

  it("detaches the document listener when open becomes false and for initially closed modals", async () => {
    const navigateTo = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigateTo", navigateTo);
    const addSpy = vi.spyOn(document, "addEventListener");
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const keydownAdds = () =>
      addSpy.mock.calls.filter(([type]) => type === "keydown").length;
    const keydownRemoves = () =>
      removeSpy.mock.calls.filter(([type]) => type === "keydown").length;
    const baselineAdds = keydownAdds();
    const baselineRemoves = keydownRemoves();
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { open: false, closeTo: "/events/x" },
      slots: { default: '<button type="button">Inside</button>' },
      global: globalStubs,
    });
    await flushPromises();
    expect(keydownAdds()).toBe(baselineAdds);
    expect(keydownRemoves()).toBe(baselineRemoves);
    await wrapper.setProps({ open: true });
    await flushPromises();
    expect(keydownAdds()).toBe(baselineAdds + 1);
    dispatchKey("Escape");
    await flushPromises();
    expect(navigateTo).toHaveBeenCalledTimes(1);
    await wrapper.setProps({ open: false });
    await flushPromises();
    expect(keydownRemoves()).toBe(baselineRemoves + 1);
    dispatchKey("Escape");
    await flushPromises();
    expect(navigateTo).toHaveBeenCalledTimes(1);
    wrapper.unmount();
    const openWrapper = mount(Modal, {
      attachTo: document.body,
      props: { open: true, closeTo: "/events/y" },
      slots: { default: '<button type="button">Inside</button>' },
      global: globalStubs,
    });
    await flushPromises();
    expect(keydownAdds()).toBe(baselineAdds + 2);
    openWrapper.unmount();
    expect(keydownRemoves()).toBe(baselineRemoves + 2);
    vi.unstubAllGlobals();
  });

  it("moves focus to the last content control on Shift+Tab from outside the dialog", async () => {
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { closeTo: "/events" },
      slots: {
        default:
          '<input data-test="first" name="first" /><button type="button" data-test="second">Second</button>',
      },
      global: globalStubs,
    });
    await flushPromises();
    const outside = document.createElement("button");
    outside.textContent = "Outside";
    document.body.append(outside);
    outside.focus();
    dispatchKey("Tab", { shiftKey: true });
    await flushPromises();
    expect(document.activeElement).toBe(
      wrapper.get('[data-test="second"]').element,
    );
    wrapper.unmount();
    outside.remove();
  });

  it("handles Escape from document focus outside the dialog and cleans up on unmount", async () => {
    const navigateTo = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigateTo", navigateTo);
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    const wrapper = mount(Modal, {
      attachTo: document.body,
      props: { closeTo: "/events/x" },
      slots: { default: '<button type="button">Inside</button>' },
      global: globalStubs,
    });
    await flushPromises();
    // Move focus outside after mount to simulate focus escaping.
    outside.focus();
    dispatchKey("Escape");
    await flushPromises();
    expect(navigateTo).toHaveBeenCalledTimes(1);
    expect(navigateTo).toHaveBeenCalledWith("/events/x");
    expect(wrapper.emitted("close")).toBeUndefined();
    wrapper.unmount();
    navigateTo.mockClear();
    outside.focus();
    dispatchKey("Escape");
    await flushPromises();
    expect(navigateTo).not.toHaveBeenCalled();
    outside.remove();
    vi.unstubAllGlobals();
  });
});

describe("UiModalBox", () => {
  it("renders modal-box, prose, slot, and forwarded data-cy/aria attrs", () => {
    const wrapper = mount(ModalBox, {
      props: {
        prose: true,
        "data-cy": "modal-box",
        "aria-label": "Dialog content",
      },
      slots: { default: "<p>Body</p>" },
    });
    const box = wrapper.get("div");
    expect(box.classes()).toEqual(
      expect.arrayContaining(["modal-box", "prose"]),
    );
    expect(box.attributes("data-cy")).toBe("modal-box");
    expect(box.attributes("aria-label")).toBe("Dialog content");
    expect(box.get("p").text()).toBe("Body");
  });

  it("keeps modal-box absent when conditional content is false and allows bare loading", async () => {
    const show = ref(false);
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            Modal,
            { closeTo: "/events/x" },
            {
              default: () =>
                show.value
                  ? h(
                      ModalBox,
                      { prose: true, "data-cy": "content-box" },
                      () => "Content",
                    )
                  : h("div", { class: "loading loading-bars loading-lg" }),
            },
          );
      },
    });
    const wrapper = mount(Host, { global: globalStubs });
    expect(wrapper.find("dialog .modal-box").exists()).toBe(false);
    expect(wrapper.find("dialog .loading").exists()).toBe(true);

    show.value = true;
    await wrapper.vm.$nextTick();
    expect(wrapper.find("dialog .modal-box").exists()).toBe(true);
    expect(wrapper.get("[data-cy='content-box']").text()).toBe("Content");
  });
  it("omits prose by default", () => {
    const wrapper = mount(ModalBox, { slots: { default: "Body" } });
    expect(wrapper.get("div").classes()).toContain("modal-box");
    expect(wrapper.get("div").classes()).not.toContain("prose");
  });

  it.each([
    "event remove-movie",
    "watch-list remove-movie",
    "admin delete",
    "admin send-verification",
  ])(
    "keeps modal-box absent when conditional %s data is false",
    async (label) => {
      const show = ref(false);
      const Host = defineComponent({
        setup() {
          return () =>
            h(
              Modal,
              { closeTo: "/events/x" },
              {
                default: () =>
                  show.value
                    ? h(ModalBox, { prose: true }, () => `${label} content`)
                    : null,
              },
            );
        },
      });
      const wrapper = mount(Host, { global: globalStubs });
      expect(wrapper.find("dialog .modal-box").exists()).toBe(false);
      show.value = true;
      await wrapper.vm.$nextTick();
      expect(wrapper.find("dialog .modal-box").exists()).toBe(true);
      expect(wrapper.get("dialog .modal-box").text()).toContain(
        `${label} content`,
      );
    },
  );

  it("renders a loading box inside UiModalBox", () => {
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            Modal,
            { closeTo: "/events/x" },
            {
              default: () =>
                h(ModalBox, { prose: true }, () =>
                  h("div", { class: "loading" }),
                ),
            },
          );
      },
    });
    const wrapper = mount(Host, { global: globalStubs });
    expect(wrapper.find("dialog .modal-box .loading").exists()).toBe(true);
  });
});

describe("UiModalActions", () => {
  it("renders modal-action with caller class, slot, and forwarded attrs", () => {
    const wrapper = mount(ModalActions, {
      props: {
        class: "extra",
        "data-cy": "modal-actions",
        "aria-label": "Actions",
      },
      slots: { default: "<button>Confirm</button>" },
    });
    const actions = wrapper.get("div");
    expect(actions.classes()).toEqual(
      expect.arrayContaining(["modal-action", "extra"]),
    );
    expect(actions.attributes("data-cy")).toBe("modal-actions");
    expect(actions.attributes("aria-label")).toBe("Actions");
    expect(actions.get("button").text()).toBe("Confirm");
  });
});
