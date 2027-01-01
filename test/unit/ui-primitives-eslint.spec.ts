import { ESLint, Linter } from "eslint";
import vuePlugin from "eslint-plugin-vue";
import { describe, expect, it } from "vitest";
import vueParser from "vue-eslint-parser";
import plugin from "../../eslint-rules/ui-primitives.mjs";

const pluginName = "ui-primitives";
const allRules = {
  [`${pluginName}/no-raw-controls`]: "error",
  [`${pluginName}/no-control-classes`]: "error",
  [`${pluginName}/require-disable-reason`]: "error",
};

function lint(code: string, options: { vue?: boolean } = {}) {
  const linter = new Linter();
  const languageOptions = options.vue
    ? {
        parser: vueParser,
        parserOptions: { ecmaVersion: "latest", sourceType: "module" },
      }
    : {
        parserOptions: {
          ecmaVersion: "latest",
          sourceType: "module",
          ecmaFeatures: { jsx: true },
        },
      };
  const config = options.vue
    ? {
        files: ["**/*.{js,vue}"],
        languageOptions,
        processor: "vue/vue",
        plugins: { [pluginName]: plugin, vue: vuePlugin },
        rules: { ...allRules, "vue/comment-directive": "error" },
      }
    : {
        files: ["**/*.{js,vue}"],
        languageOptions,
        plugins: { [pluginName]: plugin },
        rules: allRules,
      };
  return linter.verify(code, config, options.vue ? "Test.vue" : "Test.js");
}

function rawMessages(code: string, vue = false) {
  return lint(code, { vue })
    .filter((m) => m.ruleId === `${pluginName}/no-raw-controls`)
    .map((m) => m.message);
}

function classMessages(code: string, vue = false) {
  return lint(code, { vue })
    .filter((m) => m.ruleId === `${pluginName}/no-control-classes`)
    .map((m) => m.message);
}

describe("ui-primitives/no-raw-controls", () => {
  it("rejects raw controls in Vue templates", () => {
    for (const tag of ["input", "button", "select", "textarea"]) {
      const code = `<template><${tag} /></template>`;
      const messages = rawMessages(code, true);
      expect(messages, tag).toHaveLength(1);
      expect(messages[0]).toContain(tag);
    }
  });

  it("allows hidden inputs and reasoned inline disables in Vue templates", () => {
    expect(
      rawMessages(
        '<template><input type="hidden" name="code" /></template>',
        true,
      ),
    ).toEqual([]);
    expect(
      rawMessages(
        "<template>\n<!-- eslint-disable-next-line ui-primitives/no-raw-controls -- DaisyUI drawer toggle -->\n<button />\n</template>",
        true,
      ),
    ).toEqual([]);
  });

  it("rejects raw controls in JSX", () => {
    for (const tag of ["input", "button", "select", "textarea"]) {
      const code = `const x = <${tag} />;`;
      const messages = rawMessages(code);
      expect(messages, tag).toHaveLength(1);
      expect(messages[0]).toContain(tag);
    }
  });

  it("allows hidden inputs, primitive components, and reasoned disables in JSX", () => {
    expect(rawMessages('const x = <input type="hidden" />;')).toEqual([]);
    expect(rawMessages("const x = <UiButton />;")).toEqual([]);
    expect(
      rawMessages(
        "// eslint-disable-next-line ui-primitives/no-raw-controls -- wrapper needed\nconst x = <button />;",
      ),
    ).toEqual([]);
  });
});

describe("ui-primitives/no-control-classes", () => {
  it("rejects control and modal classes in Vue templates", () => {
    for (const code of [
      '<template><div class="btn btn-primary" /></template>',
      '<template><div class="input w-full" /></template>',
      '<template><div class="modal-box" /></template>',
      '<template><div :class="{ toggle: active }" /></template>',
      '<template><div :class="`btn ${active}`" /></template>',
    ]) {
      const messages = classMessages(code, true);
      expect(messages.length, code).toBeGreaterThan(0);
      expect(messages[0]).toContain("ui-primitives");
    }
  });

  it("allows layout and semantic classes and reasoned disables in Vue templates", () => {
    expect(
      classMessages(
        '<template><div class="flex w-full p-2 link link-hover" /></template>',
        true,
      ),
    ).toEqual([]);
    expect(
      classMessages(
        '<template>\n<!-- eslint-disable-next-line ui-primitives/no-control-classes -- disclosure summary -->\n<summary class="btn btn-ghost" />\n</template>',
        true,
      ),
    ).toEqual([]);
  });

  it("rejects control and modal classes in JSX", () => {
    for (const code of [
      'const x = <div class="btn btn-sm" />;',
      'const x = <div className="modal-backdrop" />;',
      "const x = <div className={`btn-circle ${size}`} />;",
    ]) {
      const messages = classMessages(code);
      expect(messages.length, code).toBeGreaterThan(0);
      expect(messages[0]).toContain("ui-primitives");
    }
  });

  it("allows layout classes and reasoned disables in JSX", () => {
    expect(classMessages('const x = <div class="flex w-full" />;')).toEqual([]);
    expect(classMessages('const x = <div className="card-body" />;')).toEqual(
      [],
    );
    expect(
      classMessages(
        '// eslint-disable-next-line ui-primitives/no-control-classes -- disclosure summary\nconst x = <summary class="btn-ghost" />;',
      ),
    ).toEqual([]);
  });
});

it("handles variant prefixes, Tailwind select utilities, and clsx calls", () => {
  for (const code of [
    '<template><div class="hover:btn-primary" /></template>',
    '<template><div class="sm:input-error" /></template>',
    '<template><div class="dark:modal-box" /></template>',
  ]) {
    expect(classMessages(code, true).length, code).toBeGreaterThan(0);
  }
  expect(
    classMessages(
      '<template><div class="select-none select-text select-all select-auto" /></template>',
      true,
    ),
  ).toEqual([]);
  expect(
    classMessages('const x = <div class={clsx("btn btn-primary")} />;').length,
  ).toBeGreaterThan(0);
  expect(
    classMessages('const x = <div className={clsx("modal-box")} />;').length,
  ).toBeGreaterThan(0);
});

it("rejects important-modifier control tokens and ignores false HTML comments", () => {
  for (const code of [
    '<template><div class="!btn" /></template>',
    '<template><div class="btn!" /></template>',
    '<template><div class="hover:input-error!" /></template>',
  ]) {
    expect(classMessages(code, true).length, code).toBeGreaterThan(0);
  }
  for (const code of [
    'const x = <div className="!btn" />;',
    'const x = <div className="btn!" />;',
    'const x = <div className="hover:input-error!" />;',
  ]) {
    expect(classMessages(code).length, code).toBeGreaterThan(0);
  }
  expect(
    classMessages('<template><div class="!mt-0" /></template>', true),
  ).toEqual([]);
  expect(classMessages('const x = <div className="!mt-0" />;')).toEqual([]);
  const reasonLines = (code: string, vue = false) =>
    lint(code, { vue }).filter(
      (m) => m.ruleId === `${pluginName}/require-disable-reason`,
    );
  expect(
    reasonLines(
      '<template><div title="<!-- eslint-disable -->" /></template>',
      true,
    ),
  ).toEqual([]);
  expect(
    reasonLines(
      '<template><div :title="`<!-- eslint-disable -->`" /></template>',
      true,
    ),
  ).toEqual([]);
  expect(
    reasonLines(
      '<script setup lang="ts">const copy = "<!-- eslint-disable ui-primitives/no-control-classes -->";</script><template><div /></template>',
      true,
    ),
  ).toEqual([]);
  expect(
    reasonLines('const copy = "<template><!-- eslint-disable --></template>";'),
  ).toEqual([]);
});

describe("ui-primitives/require-disable-reason", () => {
  function reasonMessages(code: string, vue = false) {
    return lint(code, { vue })
      .filter((m) => m.ruleId === `${pluginName}/require-disable-reason`)
      .map((m) => m.message);
  }

  it("rejects bare disables and accepts reasoned disables for all directive forms", () => {
    // Vue next-line and block directives
    expect(
      reasonMessages(
        "<template><!-- eslint-disable-next-line ui-primitives/no-raw-controls --><button /></template>",
        true,
      ),
    ).toHaveLength(1);
    expect(
      reasonMessages(
        "<template>\n<!-- eslint-disable-next-line ui-primitives/no-raw-controls -- DaisyUI drawer toggle -->\n<button />\n</template>",
        true,
      ),
    ).toEqual([]);
    expect(
      reasonMessages(
        "<template><!-- eslint-disable ui-primitives/no-raw-controls --><button /></template>",
        true,
      ),
    ).toHaveLength(1);
    expect(
      reasonMessages(
        "<template><!-- eslint-disable ui-primitives/no-raw-controls -- wrapper needed --><button /></template>",
        true,
      ),
    ).toEqual([]);

    // JSX/JS next-line, line, and block directives
    expect(
      reasonMessages(
        '// eslint-disable-next-line ui-primitives/no-control-classes\nconst x = <div class="btn" />;',
      ),
    ).toHaveLength(1);
    expect(
      reasonMessages(
        '// eslint-disable-next-line ui-primitives/no-control-classes -- disclosure summary\nconst x = <div class="btn" />;',
      ),
    ).toEqual([]);
    expect(
      reasonMessages(
        'const x = <div class="btn" />; // eslint-disable-line ui-primitives/no-control-classes',
      ),
    ).toHaveLength(1);
    expect(
      reasonMessages(
        'const x = <div class="btn" />; // eslint-disable-line ui-primitives/no-control-classes -- disclosure summary',
      ),
    ).toEqual([]);
    expect(
      reasonMessages(
        '/* eslint-disable ui-primitives/no-control-classes */\nconst x = <div class="btn" />;',
      ),
    ).toHaveLength(1);
    expect(
      reasonMessages(
        '/* eslint-disable ui-primitives/no-control-classes -- disclosure summary */\nconst x = <div class="btn" />;',
      ),
    ).toEqual([]);
  });
  function reasonDetails(code: string, vue = false) {
    return lint(code, { vue }).filter(
      (m) => m.ruleId === `${pluginName}/require-disable-reason`,
    );
  }

  it("reports directive lines and ignores ordinary copy and multiline block reasons", () => {
    expect(
      reasonDetails(
        "<template>\n<!-- eslint-disable-next-line ui-primitives/no-raw-controls -->\n<button />\n</template>",
        true,
      ).map((m) => m.line),
    ).toEqual([2]);
    expect(
      reasonDetails(
        "<template>\n<!-- eslint-disable ui-primitives/no-raw-controls -->\n<button />\n</template>",
        true,
      ).map((m) => m.line),
    ).toEqual([2]);
    expect(
      reasonDetails(
        '// eslint-disable-next-line ui-primitives/no-control-classes\nconst x = <div class="btn" />;',
      ).map((m) => m.line),
    ).toEqual([1]);
    expect(
      reasonDetails(
        'const x = <div class="btn" />; // eslint-disable-line ui-primitives/no-control-classes',
      ).map((m) => m.line),
    ).toEqual([1]);
    expect(
      reasonDetails(
        '/* eslint-disable ui-primitives/no-control-classes */\nconst x = <div class="btn" />;',
      ).map((m) => m.line),
    ).toEqual([1]);
    expect(
      reasonDetails(
        'const copy = "Never use eslint-disable without a reason";',
      ),
    ).toEqual([]);
    expect(
      reasonDetails(
        '/* eslint-disable ui-primitives/no-control-classes\n * -- keep temporary exception\n */\nconst x = <div class="btn" />;',
      ),
    ).toEqual([]);
  });
});

describe("ui-primitives ESLint config", () => {
  it("applies rules outside the primitive folder and exempts only control rules inside it", async () => {
    const eslint = new ESLint({ cwd: process.cwd() });
    const signIn = await eslint.calculateConfigForFile("src/pages/sign-in.vue");
    const home = await eslint.calculateConfigForFile(
      "src/components/HomeHub.vue",
    );
    const primitive = await eslint.calculateConfigForFile(
      "src/components/ui/Button.tsx",
    );

    const severity = (rule: unknown) => (Array.isArray(rule) ? rule[0] : rule);
    for (const config of [signIn, home]) {
      for (const rule of [
        "no-raw-controls",
        "no-control-classes",
        "require-disable-reason",
      ]) {
        const configured = config.rules?.[`${pluginName}/${rule}`];
        expect([2, "error"]).toContain(severity(configured));
      }
    }
    expect(primitive.rules?.[`${pluginName}/no-raw-controls`]).toBeUndefined();
    expect(
      primitive.rules?.[`${pluginName}/no-control-classes`],
    ).toBeUndefined();
    expect([2, "error"]).toContain(
      severity(primitive.rules?.[`${pluginName}/require-disable-reason`]),
    );
  });
});
