// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import Toggle from "~/components/ui/Toggle";

describe("UiToggle", () => {
  it("renders label and places data-cy, aria, and caller class on the checkbox input", () => {
    const wrapper = mount(Toggle, {
      props: {
        modelValue: false,
        label: "Show Watched",
        name: "showWatched",
        id: "show-watched",
      },
      attrs: {
        "data-cy": "what-to-watch-show-watched",
        "aria-label": "Show Watched",
        class: "extra-toggle",
      },
    });
    const label = wrapper.get("label");
    const input = wrapper.get("input");
    expect(label.text()).toBe("Show Watched");
    expect(label.element.contains(input.element)).toBe(true);
    expect(label.classes()).toEqual(
      expect.arrayContaining(["label", "cursor-pointer", "gap-2"]),
    );
    expect(input.attributes("type")).toBe("checkbox");
    expect(input.attributes("name")).toBe("showWatched");
    expect(input.attributes("id")).toBe("show-watched");
    expect(input.attributes("data-cy")).toBe("what-to-watch-show-watched");
    expect(input.attributes("aria-label")).toBe("Show Watched");
    expect(input.classes()).toEqual(
      expect.arrayContaining(["toggle", "extra-toggle"]),
    );
    expect(label.classes()).not.toContain("extra-toggle");
  });

  it("reflects modelValue and emits update:modelValue on change", async () => {
    const wrapper = mount(Toggle, {
      props: { modelValue: false, label: "Show Watched" },
    });
    const input = wrapper.get("input");
    expect((input.element as HTMLInputElement).checked).toBe(false);
    await input.setValue(true);
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([true]);
    await input.setValue(false);
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([false]);

    await wrapper.setProps({ modelValue: true });
    expect((input.element as HTMLInputElement).checked).toBe(true);
  });

  it("disables the input", () => {
    const wrapper = mount(Toggle, {
      props: { modelValue: true, label: "Disabled", disabled: true },
    });
    expect(wrapper.get("input").attributes("disabled")).toBeDefined();
  });
});
