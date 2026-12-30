<script setup lang="ts">
import { useInstalledMode } from "~/composables/useInstalledMode";

definePageMeta({
  auth: false,
});

useHead({
  title: () => "Help & FAQ - Basement of Stinkology",
  meta: [
    {
      name: "description",
      content:
        "Answers about Basement of Stinkology accounts, sign-in, home screen install, events, watch lists, roles, privacy, and contact.",
    },
  ],
});

const { installed } = useInstalledMode();
</script>

<template>
  <main
    class="container mx-auto max-w-3xl flex-1 px-4 py-10"
    data-cy="faq-page"
  >
    <article class="prose max-w-none">
      <h1>Help &amp; FAQ</h1>
      <p data-cy="faq-intro">
        Short answers about Basement of Stinkology, our private movie club for
        friends.
      </p>
      <p>
        See the
        <NuxtLink to="/changelog" data-cy="faq-changelog-link"
          >Release Notes</NuxtLink
        >
        for notable changes.
      </p>

      <nav aria-label="On this page" data-cy="faq-contents">
        <ul>
          <li><a href="#about">What is Basement of Stinkology?</a></li>
          <li><a href="#access">How do I get an account?</a></li>
          <li><a href="#sign-in">How do I sign in?</a></li>
          <li><a href="#install">How do I add it to my home screen?</a></li>
          <li>
            <a href="#events"
              >What are events, watch lists, and watched logs?</a
            >
          </li>
          <li><a href="#roles">Who can do what?</a></li>
          <li>
            <a href="#privacy"
              >Where is the privacy notice and who can I contact?</a
            >
          </li>
        </ul>
      </nav>

      <section id="about" data-cy="faq-section-about">
        <h2>What is Basement of Stinkology?</h2>
        <p>
          Basement of Stinkology is a private movie club for friends. We add
          movies to the group watch list, see what everyone wants to watch next,
          and keep a log of what we watched together at events.
        </p>
      </section>

      <section id="access" data-cy="faq-section-access">
        <h2>How do I get an account?</h2>
        <p>
          Accounts are invite-only. Ask a group admin for an invitation. There
          is no public self sign-up; the sign-up page only explains that
          accounts are invite-only.
        </p>
      </section>

      <section id="sign-in" data-cy="faq-section-sign-in">
        <h2>How do I sign in?</h2>
        <p>
          Use the email and password for your invited account, request an email
          sign-in link from the
          <NuxtLink to="/sign-in">sign-in page</NuxtLink>, or choose Google if
          it matches an invited existing account. Every sign-in method requires
          an existing invited account and none of them create a new account.
        </p>
      </section>

      <section id="install" data-cy="faq-section-install">
        <h2>How do I add it to my home screen?</h2>
        <template v-if="!installed">
          <p>
            You can install Basement of Stinkology from your browser and open it
            from your home screen without keeping a browser tab open. Follow the
            steps for your device on the
            <NuxtLink to="/install" data-cy="faq-install-link"
              >Add to Home Screen page</NuxtLink
            >. A home screen app may ask you to sign in again.
          </p>
        </template>
        <p v-else data-cy="faq-already-installed">
          This app is already installed. Open it from your home screen or app
          list.
        </p>
      </section>

      <section id="events" data-cy="faq-section-events">
        <h2>What are events, watch lists, and watched logs?</h2>
        <p>
          An event is a movie night or archive entry with a name and year. One
          event can be active and appear on the home hub. A watch list holds
          movies chosen for the active event. What to Watch shows the shared
          list of picks with who is interested and whether a movie has been
          watched. A watched log records the movies actually watched at an event
          with viewing times.
        </p>
        <p>
          Editors can add movies and mark themselves interested on What to
          Watch. Viewers can browse without adding.
        </p>
      </section>

      <section id="roles" data-cy="faq-section-roles">
        <h2>Who can do what?</h2>
        <ul>
          <li>
            <strong>Viewers:</strong> Verified viewers can browse the active
            event, What to Watch, events, and their own profile. They can edit
            their own profile and upload an avatar, but they cannot add movies,
            mark interest, log movies, or edit club content such as events,
            movies, or watch lists.
          </li>
          <li>
            <strong>Editors:</strong> Verified editors can also add movies, mark
            interest, create events, log, edit, or remove watched movies while
            an event is unlocked, and manage watch lists.
          </li>
          <li>
            <strong>Admins:</strong> Verified admins can also invite and manage
            users and set, lock, or unlock events.
          </li>
        </ul>
        <p>
          Unverified accounts are asked to verify their email before using the
          site. If you need edit access, ask an admin.
        </p>
      </section>

      <section id="privacy" data-cy="faq-section-privacy">
        <h2>Where is the privacy notice and who can I contact?</h2>
        <p>
          Read the <NuxtLink to="/privacy">Privacy Notice</NuxtLink> for how
          Basement of Stinkology handles data and how to make a privacy request.
          For access or app help, email
          <a href="mailto:help@dierkens.dev">help@dierkens.dev</a>.
        </p>
      </section>
    </article>
  </main>
</template>
