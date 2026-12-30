<script setup lang="ts">
import {
  formatChangelogDate,
  parseChangelog,
  splitInlineCode,
} from "~/utils/changelog.util";
import changelogMarkdown from "../../CHANGELOG.md?raw";

definePageMeta({
  auth: false,
});

useHead({
  title: () => "Release Notes - Basement of Stinkology",
  meta: [
    {
      name: "description",
      content:
        "Notable user-facing changes and release notes for Basement of Stinkology.",
    },
  ],
});

const releases = parseChangelog(changelogMarkdown);
</script>

<template>
  <main
    class="container mx-auto max-w-3xl flex-1 px-4 py-10"
    data-cy="changelog-page"
  >
    <article class="prose max-w-none">
      <h1>Release Notes</h1>
      <p data-cy="changelog-intro">
        Notable changes for members and visitors of Basement of Stinkology.
      </p>

      <p v-if="releases.length === 0" data-cy="changelog-empty">
        No release notes yet.
      </p>

      <section
        v-for="release in releases"
        :key="release.version"
        :data-cy="`changelog-release-${release.version}`"
      >
        <h2>
          {{ release.version }}
          <time
            v-if="release.date"
            :datetime="release.date"
            class="text-sm font-normal opacity-60"
          >
            {{ formatChangelogDate(release.date) }}
          </time>
        </h2>
        <ul>
          <li
            v-for="(change, changeIndex) in release.changes"
            :key="changeIndex"
          >
            <template
              v-for="(part, partIndex) in splitInlineCode(change)"
              :key="partIndex"
            >
              <code v-if="part.code">{{ part.text }}</code>
              <template v-else>{{ part.text }}</template>
            </template>
          </li>
        </ul>
      </section>
    </article>
  </main>
</template>
