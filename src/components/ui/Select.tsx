import { clsx } from "clsx";
import {
  defineComponent,
  useAttrs,
  type PropType,
  type SelectHTMLAttributes,
} from "vue";
import { useFieldMeta } from "~/composables/useFieldMeta";
import { defaultProps } from "~/utils/html-attributes.util";
import FormControl from "./FormControl";
import Label from "./Label";

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    label: {
      type: String,
      default: undefined,
    },
    description: {
      type: String,
      default: undefined,
    },
    errors: {
      type: [Array, String] as PropType<string[] | string>,
      default: () => [],
    },
    autoFocus: {
      type: Boolean,
      default: false,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
    onChange: {
      type: Function as PropType<SelectHTMLAttributes["onChange"]>,
      default: undefined,
    },
    name: {
      type: String as PropType<SelectHTMLAttributes["name"]>,
      default: undefined,
    },
    value: {
      type: String as PropType<SelectHTMLAttributes["value"]>,
      default: undefined,
    },
  },
  emits: ["update:value", "blur", "input"],
  setup(props, context) {
    const attrs = useAttrs();
    const { errors, controlId, hintId, errorId, describedBy } = useFieldMeta(
      () => ({
        id: props.id,
        name: props.name,
        description: props.description,
        errors: props.errors,
      }),
    );

    return () => {
      function handleOnChange(event: Event) {
        context.emit(
          "update:value",
          (event.currentTarget as HTMLSelectElement).value,
        );

        if (props.onChange) {
          props.onChange(event);
        }
      }

      return (
        <FormControl>
          <Label for={controlId.value}>{props.label}</Label>

          <select
            {...attrs}
            autofocus={props.autoFocus}
            aria-describedby={describedBy.value || undefined}
            aria-invalid={errors.value.length ? "true" : undefined}
            class={clsx(
              "select w-full",
              {
                "select-error": errors.value.length,
              },
              props.class,
            )}
            disabled={props.disabled}
            id={controlId.value}
            name={props.name}
            value={props.value}
            onChange={handleOnChange}
            onBlur={(event: Event) => context.emit("blur", event)}
          >
            {context.slots.default && context.slots.default()}
          </select>

          {props.description && (
            <div id={hintId.value} class="text-sm">
              {props.description}
            </div>
          )}

          {errors.value.length ? (
            <div id={errorId.value} class="text-sm text-error py-2">
              {errors.value.join(" ")}
            </div>
          ) : null}
        </FormControl>
      );
    };
  },
  computed: {
    inputValue: {
      get() {
        return this.value;
      },
      set(value: string) {
        this.$emit("input", value);
      },
    },
  },
});
