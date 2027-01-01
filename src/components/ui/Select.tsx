import { clsx } from "clsx";
import {
  computed,
  defineComponent,
  useAttrs,
  useId,
  type PropType,
  type SelectHTMLAttributes,
} from "vue";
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
    onBlur: {
      type: Function as PropType<SelectHTMLAttributes["onBlur"]>,
      default: undefined,
    },
  },
  emits: ["update:value", "blur", "input"],
  setup(props, context) {
    const generatedId = useId();
    const attrs = useAttrs();

    const errors = computed(() => {
      if (Array.isArray(props.errors)) {
        return props.errors;
      }

      if (typeof props.errors === "string" && props.errors.length) {
        return [props.errors];
      }

      return [];
    });

    const controlId = computed(() => props.id || props.name || generatedId);
    const hintId = computed(() => `${controlId.value}-hint`);
    const errorId = computed(() => `${controlId.value}-error`);
    const describedBy = computed(() =>
      [
        props.description ? hintId.value : null,
        errors.value.length ? errorId.value : null,
      ]
        .filter(Boolean)
        .join(" "),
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
            onBlur={(event: Event) => {
              context.emit("blur");
              if (props.onBlur) {
                props.onBlur(event);
              }
            }}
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
