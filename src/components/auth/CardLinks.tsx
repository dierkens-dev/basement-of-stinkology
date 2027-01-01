import { defineComponent } from "vue";

export default defineComponent({
  setup(_, context) {
    return () => {
      return (
        <div class="flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-1">
          {context.slots.default && context.slots.default()}
        </div>
      );
    };
  },
});
