// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import FileInput from "~/components/ui/FileInput";

describe("UiFileInput", () => {
  it("wires label, hint, error, accept, disabled, width, and input attrs", () => {
    const wrapper = mount(FileInput, {
      props: {
        name: "file",
        label: "Backdrop image",
        description: "PNG or JPEG",
        errors: ["Please select a backdrop image."],
        accept: "image/png,image/jpeg",
        disabled: true,
      },
      attrs: { "data-cy": "upload-file", "aria-label": "Upload image" },
    });
    const input = wrapper.get("input");
    expect(input.attributes("type")).toBe("file");
    expect(input.attributes("id")).toBe("file");
    expect(input.attributes("accept")).toBe("image/png,image/jpeg");
    expect(input.attributes("disabled")).toBeDefined();
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(input.attributes("aria-describedby")).toBe("file-hint file-error");
    expect(input.attributes("data-cy")).toBe("upload-file");
    expect(input.attributes("aria-label")).toBe("Upload image");
    expect(input.classes()).toEqual(
      expect.arrayContaining(["file-input", "w-full"]),
    );
    expect(wrapper.get("label").attributes("for")).toBe("file");
    expect(wrapper.get("#file-hint").text()).toBe("PNG or JPEG");
    expect(wrapper.get("#file-error").text()).toBe(
      "Please select a backdrop image.",
    );
  });

  it("emits change with the native event and omits errors when empty", async () => {
    const wrapper = mount(FileInput, {
      props: { name: "file", label: "Avatar", errors: "" },
    });
    const input = wrapper.get("input");
    expect(wrapper.find(".text-error").exists()).toBe(false);
    expect(input.classes()).not.toContain("input-error");
    await input.trigger("change");
    const emitted = wrapper.emitted("change");
    expect(emitted).toHaveLength(1);
    expect(emitted?.[0]?.[0]).toBeInstanceOf(Event);
  });
});
