import { clsx } from "clsx";
import { defineComponent, useAttrs } from "vue";
import { defaultProps } from "~/utils/html-attributes.util";

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
  },
  setup(props, { slots }) {
    const attrs = useAttrs();

    return () => (
      <div {...attrs} id={props.id} class={clsx("flex flex-col mb-3", props.class)}>
        {slots.default && slots.default()}
      </div>
    );
  },
});
