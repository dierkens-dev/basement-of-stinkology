import { clsx } from "clsx";
import { defineComponent, useAttrs, type PropType } from "vue";

export default defineComponent({
  inheritAttrs: false,
  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
    label: {
      type: String as PropType<string>,
      default: undefined,
    },
    name: {
      type: String as PropType<string>,
      default: undefined,
    },
    id: {
      type: String as PropType<string>,
      default: undefined,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  emits: ["update:modelValue"],
  setup(props, { emit, slots }) {
    const attrs = useAttrs();

    return () => {
      const { class: attrsClass, ...inputAttrs } = attrs;

      return (
        <label class="label cursor-pointer gap-2">
          {props.label ? <span>{props.label}</span> : null}
          {slots.default && slots.default()}
          <input
            {...inputAttrs}
            type="checkbox"
            class={clsx("toggle", attrsClass)}
            id={props.id}
            name={props.name}
            checked={props.modelValue}
            disabled={props.disabled}
            onChange={(event: Event) => {
              emit(
                "update:modelValue",
                (event.currentTarget as HTMLInputElement).checked,
              );
            }}
          />
        </label>
      );
    };
  },
});
