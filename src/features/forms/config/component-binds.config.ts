import type { PublicPathState } from "vee-validate";

export const componentBindsConfig = (
  state: Pick<PublicPathState<string>, "errors">,
) => ({
  model: "value" as const,
  props: {
    errors: state.errors,
  },
});
