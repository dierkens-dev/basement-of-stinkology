import { clsx } from "clsx";
import { defineComponent, useAttrs, type PropType } from "vue";
import { useFieldMeta } from "~/composables/useFieldMeta";
import { defaultProps } from "~/utils/html-attributes.util";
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
    accept: {
      type: String,
      default: undefined,
    },
    name: {
      type: String,
      default: undefined,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  emits: ["change"],
  setup(props, { emit }) {
    const attrs = useAttrs();
    const { errors, controlId, hintId, errorId, describedBy } = useFieldMeta(
      () => ({
        id: props.id,
        name: props.name,
        description: props.description,
        errors: props.errors,
      }),
    );

    return () => (
      <div class={clsx("w-full", props.class)}>
        {props.label ? (
          <Label for={controlId.value}>{props.label}</Label>
        ) : null}

        <input
          {...attrs}
          type="file"
          class="file-input w-full"
          id={controlId.value}
          name={props.name}
          accept={props.accept}
          disabled={props.disabled}
          aria-describedby={describedBy.value || undefined}
          aria-invalid={errors.value.length ? "true" : undefined}
          onChange={(event: Event) => emit("change", event)}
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
      </div>
    );
  },
});
