import { computed, useId } from "vue";

export type FieldErrors = string | string[];

export interface FieldMetaInput {
  id?: string;
  name?: string;
  description?: string;
  errors?: FieldErrors;
}

export function useFieldMeta(getInput: () => FieldMetaInput) {
  const generatedId = useId();

  const errors = computed(() => {
    const value = getInput().errors;
    if (Array.isArray(value)) return value;
    if (typeof value === "string" && value.length) return [value];
    return [];
  });

  const controlId = computed(
    () => getInput().id || getInput().name || generatedId,
  );
  const hintId = computed(() => `${controlId.value}-hint`);
  const errorId = computed(() => `${controlId.value}-error`);
  const describedBy = computed(() =>
    [
      getInput().description ? hintId.value : null,
      errors.value.length ? errorId.value : null,
    ]
      .filter(Boolean)
      .join(" "),
  );

  return { errors, controlId, hintId, errorId, describedBy };
}
