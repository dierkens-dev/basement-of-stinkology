import { clsx } from "clsx";
import { defineComponent, useAttrs, type PropType } from "vue";
import { useFieldMeta } from "~/composables/useFieldMeta";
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
      type: [Array, String] as PropType<string[] | string>,
      default: () => [],
    },
    ...inputProps,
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
            class={clsx({ "input-error": errors.value.length }, props.class)}
            disabled={props.disabled}
            id={controlId.value}
            name={props.name}
            type={props.type}
            value={props.value}
            onInput={handleOnInput}
            onBlur={(event: Event) => context.emit("blur", event)}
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
