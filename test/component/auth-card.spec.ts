// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { h } from "vue";
import Card from "~/components/auth/Card";
import CardActions from "~/components/auth/CardActions";
import CardLinks from "~/components/auth/CardLinks";
import { NuxtLinkStub } from "./support/nuxt-stubs";

describe("auth card primitives", () => {
  it("AuthCard has the page gutter and card styling with slot", () => {
    const wrapper = mount(Card, { slots: { default: "<p>Card content</p>" } });
    const root = wrapper.get("div");
    expect(root.classes()).toEqual(
      expect.arrayContaining([
        "card",
        "w-[calc(100%-2rem)]",
        "max-w-lg",
        "mx-auto",
        "my-6",
        "bg-base-100",
        "shadow-xl",
        "border",
        "border-neutral",
      ]),
    );
    expect(root.get("p").text()).toBe("Card content");
  });

  it("AuthCardActions stacks its slot items with a vertical gap", () => {
    const wrapper = mount(CardActions, {
      slots: { default: "<button>Submit</button><div>Links</div>" },
    });
    const root = wrapper.get("div");
    expect(root.classes()).toEqual(
      expect.arrayContaining([
        "card-actions",
        "mb-3",
        "flex",
        "flex-col",
        "items-start",
        "gap-3",
      ]),
    );
    expect(root.get("button").text()).toBe("Submit");
    expect(root.text()).toContain("Links");
  });

  it("AuthCardLinks wraps coherent whole links without internal link wrapping", () => {
    const wrapper = mount(CardLinks, {
      slots: {
        default: () => [
          h(
            NuxtLinkStub,
            {
              to: "/password-reset",
              class:
                "link hover:link-primary inline-flex items-center whitespace-nowrap",
            },
            () => "Reset Password",
          ),
          h(
            "span",
            { class: "inline-flex items-center gap-2 whitespace-nowrap" },
            [
              h("span", "or"),
              h(
                NuxtLinkStub,
                {
                  to: "/sign-in-with-email",
                  class:
                    "link hover:link-primary inline-flex items-center whitespace-nowrap",
                },
                () => "Email me a sign-in link",
              ),
            ],
          ),
        ],
      },
    });
    const root = wrapper.get("div");
    expect(root.classes()).toEqual(
      expect.arrayContaining([
        "flex",
        "w-full",
        "flex-wrap",
        "items-center",
        "justify-center",
        "gap-x-2",
        "gap-y-1",
      ]),
    );
    const links = wrapper.findAll("a");
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.classes()).toEqual(
        expect.arrayContaining([
          "link",
          "hover:link-primary",
          "inline-flex",
          "items-center",
          "whitespace-nowrap",
        ]),
      );
    }
    const group = wrapper.get("span.inline-flex");
    expect(group.text()).toContain("or");
    expect(group.find("a").exists()).toBe(true);
  });
});
