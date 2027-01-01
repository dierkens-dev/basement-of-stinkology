import { defineComponent } from "vue";

export default defineComponent({
  setup(_, context) {
    return () => {
      return (
        <div class="card w-[calc(100%-2rem)] max-w-lg mx-auto my-6 bg-base-100 shadow-xl border border-neutral">
          {context.slots.default && context.slots.default()}
        </div>
      );
    };
  },
});
