import { clsx, type ClassValue } from "clsx";
import { defineComponent, resolveComponent, useAttrs, type PropType } from "vue";
import { defaultProps } from "~/utils/html-attributes.util";
import { buttonClasses, type ButtonShape, type ButtonSize, type ButtonVariant } from "./Button";

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    to: {
      type: [String, Object] as PropType<string | Record<string, unknown>>,
      required: true,
    },
    variant: {
      type: String as PropType<ButtonVariant>,
      default: "default",
    },
    size: {
      type: String as PropType<ButtonSize>,
      default: "default",
    },
    shape: {
      type: String as PropType<ButtonShape>,
      default: "default",
    },
    block: {
      type: Boolean,
      default: false,
    },
  },
  setup(props, { slots }) {
    const attrs = useAttrs();
    const NuxtLink = resolveComponent("NuxtLink") as any;

    return () => (
      <NuxtLink
        {...attrs}
        id={props.id}
        to={props.to}
        class={buttonClasses({
          variant: props.variant,
          size: props.size,
          shape: props.shape,
          block: props.block,
          class: props.class,
        })}
      >
        {slots.default && slots.default()}
      </NuxtLink>
    );
  },
});
