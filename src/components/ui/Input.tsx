import { useFocus } from "@vueuse/core";
import { clsx } from "clsx";
import {
  defineComponent,
  ref,
  useAttrs,
  type InputHTMLAttributes,
  type PropType,
} from "vue";
import { defaultProps } from "~/utils/html-attributes.util";

export const inputProps = {
  autoFocus: {
    type: Boolean,
    default: false,
  },
  type: {
    type: String as PropType<InputHTMLAttributes["type"]>,
    default: undefined,
  },
  name: {
    type: String as PropType<InputHTMLAttributes["name"]>,
    default: undefined,
  },
  value: {
    type: String as PropType<InputHTMLAttributes["value"]>,
    default: undefined,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  onInput: {
    type: Function as PropType<InputHTMLAttributes["onInput"]>,
    default: undefined,
  },
};

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    ...inputProps,
    onBlur: {
      type: Function as PropType<InputHTMLAttributes["onBlur"]>,
      default: undefined,
    },
  },
  setup(props) {
    const target = ref();
    const attrs = useAttrs();
    useFocus(target, { initialValue: props.autoFocus });

    return () => (
      <input
        {...attrs}
        ref={target}
        autofocus={props.autoFocus}
        id={props.id}
        name={props.name}
        type={props.type}
        value={props.value}
        disabled={props.disabled}
        onInput={props.onInput}
        onBlur={props.onBlur}
        class={clsx("input w-full", props.class)}
      />
    );
  },
});
