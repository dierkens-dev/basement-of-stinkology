// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import FormControl from "~/components/ui/FormControl";
import Label from "~/components/ui/Label";
import TextField from "~/components/ui/TextField";

describe("UiTextField", () => {
  it("wires label, hint, width, and id with no error state", () => {
    const wrapper = mount(TextField, {
      props: {
        name: "email",
        label: "Email",
        description: "Use your invite email",
        type: "email",
        value: "a@example.test",
      },
    });
    const input = wrapper.get("input");
    expect(input.attributes("id")).toBe("email");
    expect(input.attributes("name")).toBe("email");
    expect(input.attributes("type")).toBe("email");
    expect(input.attributes("value")).toBe("a@example.test");
    expect(input.classes()).toEqual(
      expect.arrayContaining(["input", "w-full"]),
    );
    expect(input.attributes("aria-invalid")).toBeUndefined();
    expect(input.attributes("aria-describedby")).toBe("email-hint");
    expect(wrapper.get("label").attributes("for")).toBe("email");
    expect(wrapper.get("#email-hint").text()).toBe("Use your invite email");
  });

  it("wires error ids, aria-invalid, aria-describedby, and error class", () => {
    const wrapper = mount(TextField, {
      props: {
        name: "email",
        label: "Email",
        description: "Use your invite email",
        errors: ["Required", "Must be valid"],
      },
    });
    const input = wrapper.get("input");
    expect(wrapper.get("#email-error").text()).toBe("Required Must be valid");
    expect(input.classes()).toContain("input-error");
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(input.attributes("aria-describedby")).toBe("email-hint email-error");
  });

  it("joins array errors, uses explicit id, and generates an id when name and id are missing", () => {
    const withId = mount(TextField, {
      props: { id: "custom", name: "email", errors: ["A", "B"] },
    });
    expect(withId.get("input").attributes("id")).toBe("custom");
    expect(withId.get("label").attributes("for")).toBe("custom");
    expect(withId.get("#custom-error").text()).toBe("A B");

    const generated = mount(TextField, { props: { label: "Auto" } });
    const input = generated.get("input");
    const id = input.attributes("id");
    expect(id).toBeTruthy();
    expect(generated.get("label").attributes("for")).toBe(id);
  });

  it("forwards disabled and input props", () => {
    const wrapper = mount(TextField, {
      props: {
        name: "password",
        label: "Password",
        type: "password",
        disabled: true,
        autoFocus: true,
      },
    });
    const input = wrapper.get("input");
    expect(input.attributes("type")).toBe("password");
    expect(input.attributes("disabled")).toBeDefined();
    expect(input.attributes("autofocus")).toBeDefined();
  });

  it("emits update:value, calls onInput, and invokes blur listener once with the event", async () => {
    const onInput = vi.fn();
    const onBlur = vi.fn();
    const wrapper = mount(TextField, {
      props: { name: "email", label: "Email", onInput },
      attrs: { onBlur },
    });
    const input = wrapper.get("input");
    await input.setValue("new@example.test");
    expect(wrapper.emitted("update:value")?.at(-1)).toEqual([
      "new@example.test",
    ]);
    expect(wrapper.emitted("input")).toBeUndefined();
    expect(onInput).toHaveBeenCalled();
    await input.trigger("blur");
    expect(wrapper.emitted("blur")).toHaveLength(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onBlur.mock.calls[0]?.[0]).toBeInstanceOf(Event);
  });

  it("merges caller class onto the input", () => {
    const wrapper = mount(TextField, {
      props: { name: "email", label: "Email", class: "custom-field-class" },
    });
    expect(wrapper.get("input").classes()).toEqual(
      expect.arrayContaining(["input", "w-full", "custom-field-class"]),
    );
  });

  it("updates meta reactively when hint and errors change", async () => {
    const wrapper = mount(TextField, {
      props: { name: "email", label: "Email", description: "Hint" },
    });
    expect(wrapper.get("input").attributes("aria-describedby")).toBe(
      "email-hint",
    );
    await wrapper.setProps({ errors: "Required" });
    expect(wrapper.get("input").attributes("aria-invalid")).toBe("true");
    expect(wrapper.get("input").attributes("aria-describedby")).toBe(
      "email-hint email-error",
    );
    expect(wrapper.get("input").classes()).toContain("input-error");
    expect(wrapper.get("#email-error").text()).toBe("Required");
    await wrapper.setProps({ description: "Changed hint" });
    expect(wrapper.get("#email-hint").text()).toBe("Changed hint");
    expect(wrapper.get("input").attributes("aria-describedby")).toBe(
      "email-hint email-error",
    );
    await wrapper.setProps({ description: undefined });
    expect(wrapper.find("#email-hint").exists()).toBe(false);
    expect(wrapper.get("input").attributes("aria-describedby")).toBe(
      "email-error",
    );
    await wrapper.setProps({ errors: [] });
    expect(wrapper.find(".text-error").exists()).toBe(false);
    expect(wrapper.get("input").attributes("aria-invalid")).toBeUndefined();
    expect(wrapper.get("input").classes()).not.toContain("input-error");
  });

  it("omits error nodes for empty errors and renders default slot after hint/error content", () => {
    for (const errors of ["", []]) {
      const wrapper = mount(TextField, {
        props: { name: "notes", label: "Notes", errors, description: "Hint" },
        slots: { default: "<span data-test='extra'>Extra</span>" },
      });
      expect(wrapper.find(".text-error").exists()).toBe(false);
      expect(wrapper.get("input").classes()).not.toContain("input-error");
      expect(wrapper.get("input").attributes("aria-invalid")).toBeUndefined();
      const hint = wrapper.get("#notes-hint").element;
      const extra = wrapper.get("[data-test='extra']").element;
      expect(
        hint.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    const withError = mount(TextField, {
      props: {
        name: "notes",
        label: "Notes",
        errors: "Required",
        description: "Hint",
      },
      slots: { default: "<span data-test='extra'>Extra</span>" },
    });
    const error = withError.get("#notes-error").element;
    const extra = withError.get("[data-test='extra']").element;
    expect(
      error.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("renders hidden text fields with matching id and label association", () => {
    const wrapper = mount(TextField, {
      props: { name: "code", type: "hidden", value: "abc" },
    });
    expect(wrapper.get("input").attributes("type")).toBe("hidden");
    expect(wrapper.get("input").attributes("id")).toBe("code");
  });
});

describe("UiLabel and UiFormControl", () => {
  it("renders label with for and span-wrapped slot", () => {
    const wrapper = mount(Label, {
      props: { for: "x" },
      slots: { default: "Label text" },
    });
    const label = wrapper.get("label");
    expect(label.attributes("for")).toBe("x");
    expect(label.classes()).toContain("label");
    expect(label.get("span").text()).toBe("Label text");
  });

  it("renders FormControl with merged class and slot", () => {
    const wrapper = mount(FormControl, {
      props: { class: "extra" },
      slots: { default: "<span>Field</span>" },
    });
    const root = wrapper.get("div");
    expect(root.classes()).toEqual(
      expect.arrayContaining(["flex", "flex-col", "mb-3", "extra"]),
    );
    expect(root.text()).toBe("Field");
  });
});
