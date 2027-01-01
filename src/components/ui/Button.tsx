import { clsx, type ClassValue } from "clsx";
import {
  defineComponent,
  useAttrs,
  type ButtonHTMLAttributes,
  type PropType,
} from "vue";
import { defaultProps } from "~/utils/html-attributes.util";

export type ButtonVariant =
  | "default"
  | "plain"
  | "primary"
  | "secondary"
  | "accent"
  | "success"
  | "error"
  | "ghost"
  | "outline";
export type ButtonSize = "default" | "sm" | "lg";
export type ButtonShape = "default" | "circle" | "square";

export interface ButtonClassOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  block?: boolean;
  loading?: boolean;
  disabled?: boolean;
  class?: ClassValue;
}

export function buttonClasses(options: ButtonClassOptions): string {
  const variant = options.variant ?? "default";
  const size = options.size ?? "default";
  const shape = options.shape ?? "default";
  const plain = variant === "plain";
  const disabled = Boolean(options.disabled || options.loading);

  return clsx(
    !plain && "btn",
    !plain && variant !== "default" && `btn-${variant}`,
    !plain && size !== "default" && `btn-${size}`,
    !plain && shape !== "default" && `btn-${shape}`,
    !plain && options.block && "btn-block",
    plain && options.block && "w-full",
    !plain && disabled && "btn-disabled",
    options.class,
  );
}

export default defineComponent({
  inheritAttrs: false,
  props: {
    ...defaultProps,
    variant: {
      type: String as PropType<ButtonVariant>,
      default: "default",
    },
    size: {
      type: String as PropType<ButtonSize>,
      default: "default",
    },
    shape: {
      type: String as PropType<ButtonShape>,
      default: "default",
    },
    block: {
      type: Boolean,
      default: false,
    },
    loading: {
      type: Boolean,
      default: false,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
    onClick: {
      type: Function as PropType<ButtonHTMLAttributes["onClick"]>,
      default: undefined,
    },
    type: {
      type: String as PropType<ButtonHTMLAttributes["type"]>,
      default: "button",
    },
  },
  setup(props, { slots }) {
    const attrs = useAttrs();

    return () => {
      const className = buttonClasses({
        variant: props.variant,
        size: props.size,
        shape: props.shape,
        block: props.block,
        loading: props.loading,
        disabled: props.disabled,
        class: props.class,
      });

      return (
        <button
          {...attrs}
          id={props.id}
          type={props.type}
          disabled={Boolean(props.disabled || props.loading)}
          aria-busy={props.loading ? "true" : undefined}
          onClick={props.onClick}
          class={className}
        >
          <span
            class={clsx("loading-spinner absolute", {
              loading: props.loading,
            })}
          ></span>
          <span
            class={clsx({
              invisible: props.loading,
              contents: props.variant === "plain",
            })}
          >
            {slots.default && slots.default()}
          </span>
        </button>
      );
    };
  },
});
