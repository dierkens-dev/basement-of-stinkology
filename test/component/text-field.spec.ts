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
    expect(input.classes()).toEqual(expect.arrayContaining(["input", "w-full"]));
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

  it("emits update:value and calls onInput on input, and emits blur on blur", async () => {
    const onInput = vi.fn();
    const onBlur = vi.fn();
    const wrapper = mount(TextField, {
      props: { name: "email", label: "Email", onInput, onBlur },
      attrs: { onInput },
    });
    const input = wrapper.get("input");
    await input.setValue("new@example.test");
    expect(wrapper.emitted("update:value")?.at(-1)).toEqual(["new@example.test"]);
    expect(wrapper.emitted("input")).toBeUndefined();
    expect(onInput).toHaveBeenCalled();
    await input.trigger("blur");
    expect(wrapper.emitted("blur")).toHaveLength(1);
    expect(onBlur).toHaveBeenCalled();
  });

  it("omits error nodes for empty errors and renders default slot after hint/error content", () => {
    const wrapper = mount(TextField, {
      props: { name: "notes", label: "Notes", errors: "", description: "Hint" },
      slots: { default: "<span data-test='extra'>Extra</span>" },
    });
    expect(wrapper.find(".text-error").exists()).toBe(false);
    expect(wrapper.get("input").classes()).not.toContain("input-error");
    expect(wrapper.get("[data-test='extra']").text()).toBe("Extra");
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
