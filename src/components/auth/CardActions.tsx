import { defineComponent } from "vue";

export default defineComponent({
  setup(_, context) {
    return () => {
      return (
        <div class="card-actions mb-3 flex flex-col items-start gap-3">
          {context.slots.default && context.slots.default()}
        </div>
      );
    };
  },
});
