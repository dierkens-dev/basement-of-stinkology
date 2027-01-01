import { defineComponent, type PropType } from "vue";
import { defaultProps } from "~/utils/html-attributes.util";
import Button, { type ButtonShape, type ButtonSize, type ButtonVariant } from "./Button";

export default defineComponent({
  props: {
    ...defaultProps,
    variant: {
      type: String as PropType<ButtonVariant>,
      default: "primary",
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
    loading: {
      type: Boolean,
      default: false,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  setup(props, { slots, attrs }) {
    return () => (
      <Button
        {...attrs}
        id={props.id}
        class={props.class}
        variant={props.variant}
        size={props.size}
        shape={props.shape}
        block={props.block}
        loading={props.loading}
        disabled={props.disabled}
        type="submit"
      >
        {slots.default && slots.default()}
      </Button>
    );
  },
});
