import { clsx } from "clsx";
import {
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  resolveComponent,
  useAttrs,
  watch,
  type PropType,
} from "vue";
import { defaultProps } from "~/utils/html-attributes.util";

const focusableSelector =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusables(dialog: HTMLElement): HTMLElement[] {
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(focusableSelector),
  ).filter((element) => {
    if (element.closest(".modal-backdrop")) return false;
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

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
    const dialog = ref<HTMLDialogElement | null>(null);
    let listening = false;

    function isRootedPath(value: unknown): boolean {
      return (
        typeof value === "string" && /^\/(?!\/)[^\\\s\p{Cc}]*$/u.test(value)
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
      if (!props.open) return;
      if (event.key === "Escape") {
        event.preventDefault();
        void closeFromEscape();
        return;
      }
      if (event.key !== "Tab") return;
      const current = dialog.value;
      if (!current) return;
      const focusables = getFocusables(current);
      if (focusables.length === 0) {
        event.preventDefault();
        current.focus();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const index = active ? focusables.indexOf(active) : -1;
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          focusables[focusables.length - 1]?.focus();
        }
      } else if (index === -1 || index === focusables.length - 1) {
        event.preventDefault();
        focusables[0]?.focus();
      }
    }

    function attach() {
      if (listening) return;
      document.addEventListener("keydown", handleKeydown);
      listening = true;
    }

    function detach() {
      if (!listening) return;
      document.removeEventListener("keydown", handleKeydown);
      listening = false;
    }

    async function focusInitial() {
      await nextTick();
      const current = dialog.value;
      if (!current || !props.open) return;
      const active = document.activeElement as HTMLElement | null;
      const insideContent =
        active &&
        current.contains(active) &&
        !active.closest(".modal-backdrop");
      if (insideContent) return;
      const focusables = getFocusables(current);
      if (focusables[0]) {
        focusables[0].focus();
      } else {
        current.focus();
      }
    }

    onMounted(() => {
      if (props.open) {
        attach();
        void focusInitial();
      }
    });

    watch(
      () => props.open,
      (open) => {
        if (open) {
          attach();
          void focusInitial();
        } else {
          detach();
        }
      },
    );

    onBeforeUnmount(() => {
      detach();
    });

    return () => (
      <dialog
        {...attrs}
        ref={dialog}
        id={props.id}
        class={clsx(
          "modal modal-top sm:modal-middle",
          { "modal-open": props.open },
          props.class,
        )}
        open={props.open}
        role="dialog"
        aria-modal="true"
        tabindex="-1"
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
