import { defineComponent, useAttrs, type LabelHTMLAttributes, type PropType } from "vue";
import { defaultProps } from "~/utils/html-attributes.util";
import { clsx } from "clsx";

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    for: {
      type: String as PropType<LabelHTMLAttributes["for"]>,
      default: undefined,
    },
  },
  setup(props, { slots }) {
    const attrs = useAttrs();

    return () => (
      <label {...attrs} id={props.id} for={props.for} class={clsx("label", props.class)}>
        <span>{slots.default && slots.default()}</span>
      </label>
    );
  },
});
