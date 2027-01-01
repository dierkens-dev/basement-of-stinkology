import { clsx } from "clsx";
import { computed, defineComponent, useAttrs, useId, type PropType } from "vue";
import { defaultProps } from "~/utils/html-attributes.util";
import FormControl from "./FormControl";
import Input, { inputProps } from "./Input";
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
      type: Array as PropType<string[]> | PropType<string>,
      default: () => [],
    },
    ...inputProps,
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
      function handleOnInput(event: Event) {
        context.emit(
          "update:value",
          (event.currentTarget as HTMLInputElement).value,
        );

        if (props.onInput) {
          props.onInput(event);
        }
      }

      return (
        <FormControl>
          <Label for={controlId.value}>{props.label}</Label>

          <Input
            {...attrs}
            autoFocus={props.autoFocus}
            aria-describedby={describedBy.value || undefined}
            aria-invalid={errors.value.length ? "true" : undefined}
            class={clsx({ "input-error": errors.value.length })}
            disabled={props.disabled}
            id={controlId.value}
            name={props.name}
            type={props.type}
            value={props.value}
            onInput={handleOnInput}
            onBlur={(event: Event) => {
              context.emit("blur");
              if (props.onBlur) {
                props.onBlur(event);
              }
            }}
          />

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

          {context.slots.default && context.slots.default()}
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
