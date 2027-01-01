import { clsx } from "clsx";
import {
  defineComponent,
  h,
  resolveComponent,
  useAttrs,
  type PropType,
} from "vue";
import { defaultProps } from "~/utils/html-attributes.util";

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    open: {
      type: Boolean,
      default: true,
    },
    closeTo: {
      type: [String, Object] as PropType<string | Record<string, unknown>>,
      default: undefined,
    },
    closeLabel: {
      type: String,
      default: "Close Modal",
    },
  },
  emits: ["close"],
  setup(props, { emit, slots }) {
    const attrs = useAttrs();
    const NuxtLink = resolveComponent("NuxtLink");

    function isRootedPath(value: unknown): boolean {
      return (
        typeof value === "string" &&
        value.startsWith("/") &&
        !value.startsWith("//") &&
        !value.startsWith("/\\")
      );
    }

    function validCloseTo(value: unknown): boolean {
      if (typeof value === "string") return isRootedPath(value);
      if (value && typeof value === "object") {
        const target = value as { path?: unknown; name?: unknown };
        return (
          isRootedPath(target.path) ||
          (typeof target.name === "string" && target.name.length > 0)
        );
      }
      return false;
    }

    async function closeFromEscape() {
      if (!validCloseTo(props.closeTo)) {
        emit("close");
        return;
      }
      try {
        await navigateTo(props.closeTo as Parameters<typeof navigateTo>[0]);
      } catch {
        emit("close");
      }
    }

    function handleKeydown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      void closeFromEscape();
    }

    return () => (
      <dialog
        {...attrs}
        id={props.id}
        class={clsx(
          "modal modal-top sm:modal-middle",
          { "modal-open": props.open },
          props.class,
        )}
        open={props.open}
        onKeydown={handleKeydown}
      >
        {slots.default && slots.default()}
        <div class="modal-backdrop bg-black/30">
          {validCloseTo(props.closeTo) ? (
            h(
              NuxtLink,
              { to: props.closeTo as Parameters<typeof navigateTo>[0] },
              { default: () => props.closeLabel },
            )
          ) : (
            <button type="button" onClick={() => emit("close")}>
              {props.closeLabel}
            </button>
          )}
        </div>
      </dialog>
    );
  },
});
