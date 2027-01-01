import { clsx } from "clsx";
import { defineComponent, useAttrs } from "vue";
import { defaultProps } from "~/utils/html-attributes.util";

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    prose: {
      type: Boolean,
      default: false,
    },
  },
  setup(props, { slots }) {
    const attrs = useAttrs();

    return () => (
      <div
        {...attrs}
        id={props.id}
        class={clsx("modal-box", { prose: props.prose }, props.class)}
      >
        {slots.default && slots.default()}
      </div>
    );
  },
});
