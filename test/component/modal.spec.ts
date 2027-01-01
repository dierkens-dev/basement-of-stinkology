// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import Modal from "~/components/ui/Modal";
import ModalActions from "~/components/ui/ModalActions";
import ModalBox from "~/components/ui/ModalBox";
import { NuxtLinkStub } from "./support/nuxt-stubs";

const globalStubs = { components: { NuxtLink: NuxtLinkStub } };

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
    await wrapper.get("dialog").trigger("keydown", { key: "Escape" });
    expect(navigateTo).toHaveBeenCalledWith("/events/stinkfest-26");
    vi.unstubAllGlobals();
  });

  it("emits close on backdrop click and Escape without closeTo", async () => {
    const navigateTo = vi.fn();
    vi.stubGlobal("navigateTo", navigateTo);
    const wrapper = mount(Modal, { global: globalStubs });
    await wrapper.get(".modal-backdrop button").trigger("click");
    await wrapper.get("dialog").trigger("keydown", { key: "Escape" });
    expect(wrapper.emitted("close")).toHaveLength(2);
    expect(navigateTo).not.toHaveBeenCalled();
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
      await invalid.get("dialog").trigger("keydown", { key: "Escape" });
      await invalid.get(".modal-backdrop button").trigger("click");
      expect(invalid.emitted("close"), String(closeTo)).toHaveLength(2);
      expect(navigateTo).not.toHaveBeenCalled();
    }

    for (const closeTo of [{ path: "/events" }, { name: "events" }]) {
      const objectTarget = mount(Modal, {
        props: { closeTo },
        global: globalStubs,
      });
      expect(objectTarget.get(".modal-backdrop a").attributes("href")).toBe(
        "path" in closeTo ? closeTo.path : "#",
      );
      await objectTarget.get("dialog").trigger("keydown", { key: "Escape" });
      expect(navigateTo).toHaveBeenCalledWith(closeTo);
    }

    navigateTo.mockRejectedValueOnce(new Error("bad route"));
    const rejected = mount(Modal, {
      props: { closeTo: "/missing" },
      global: globalStubs,
    });
    await rejected.get("dialog").trigger("keydown", { key: "Escape" });
    await Promise.resolve();
    expect(rejected.emitted("close")).toHaveLength(1);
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
