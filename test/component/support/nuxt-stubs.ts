import { defineComponent, h, type PropType } from "vue";

export const NuxtLinkStub = defineComponent({
  props: {
    to: {
      type: [String, Object] as PropType<string | Record<string, unknown>>,
      required: true,
    },
  },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        "a",
        {
          ...attrs,
          href:
            typeof props.to === "string"
              ? props.to
              : typeof props.to === "object" && props.to !== null
                ? String((props.to as { path?: string }).path ?? "#")
                : "#",
        },
        slots.default?.(),
      );
  },
});
