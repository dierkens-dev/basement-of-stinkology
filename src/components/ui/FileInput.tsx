import { clsx } from "clsx";
import { computed, defineComponent, useAttrs, useId, type PropType } from "vue";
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
      type: Array as PropType<string[]> | PropType<string>,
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
