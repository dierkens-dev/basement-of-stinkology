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

    function handleKeydown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (props.closeTo) {
        void navigateTo(props.closeTo as Parameters<typeof navigateTo>[0]);
        return;
      }
      emit("close");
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
          {props.closeTo ? (
            h(
              NuxtLink,
              { to: props.closeTo },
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
