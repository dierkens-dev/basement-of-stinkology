// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import Select from "~/components/ui/Select";

describe("UiSelect", () => {
  it("wires label, hint, error, full width, disabled, and option slot", () => {
    const wrapper = mount(Select, {
      props: {
        name: "role",
        label: "Role",
        description: "Pick a role",
        errors: ["Required"],
        disabled: true,
        value: "EDITOR",
      },
      slots: {
        default:
          '<option value="EDITOR">Editor</option><option value="ADMIN">Admin</option>',
      },
    });
    const select = wrapper.get("select");
    expect(select.attributes("id")).toBe("role");
    expect(select.attributes("name")).toBe("role");
    expect(select.attributes("disabled")).toBeDefined();
    expect(select.classes()).toEqual(
      expect.arrayContaining(["select", "w-full", "select-error"]),
    );
    expect(select.attributes("aria-invalid")).toBe("true");
    expect(select.attributes("aria-describedby")).toBe("role-hint role-error");
    expect(wrapper.get("label").attributes("for")).toBe("role");
    expect(wrapper.get("#role-hint").text()).toBe("Pick a role");
    expect(wrapper.get("#role-error").text()).toBe("Required");
    expect(wrapper.findAll("option")).toHaveLength(2);
  });

  it("uses explicit id and generated id fallback", () => {
    const explicit = mount(Select, {
      props: { id: "custom", name: "role", label: "Role" },
    });
    expect(explicit.get("select").attributes("id")).toBe("custom");
    expect(explicit.get("label").attributes("for")).toBe("custom");

    const generated = mount(Select, { props: { label: "Role" } });
    const id = generated.get("select").attributes("id");
    expect(id).toBeTruthy();
    expect(generated.get("label").attributes("for")).toBe(id);
  });

  it("emits update:value, calls onChange, and invokes blur listener once with the event", async () => {
    const onChange = vi.fn();
    const onBlur = vi.fn();
    const wrapper = mount(Select, {
      props: { name: "role", value: "VIEWER", onChange },
      attrs: { onBlur },
      slots: {
        default:
          '<option value="VIEWER">Viewer</option><option value="EDITOR">Editor</option>',
      },
    });
    await wrapper.get("select").setValue("EDITOR");
    expect(wrapper.emitted("update:value")?.at(-1)).toEqual(["EDITOR"]);
    expect(onChange).toHaveBeenCalled();
    await wrapper.get("select").trigger("blur");
    expect(wrapper.emitted("blur")).toHaveLength(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onBlur.mock.calls[0]?.[0]).toBeInstanceOf(Event);
  });
});
