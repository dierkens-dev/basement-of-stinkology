<script setup lang="ts">
definePageMeta({
  auth: false,
  layout: false,
});

useHead({
  title: () => "Privacy Notice - Basement of Stinkology",
  meta: [
    {
      name: "description",
      content:
        "How Basement of Stinkology handles account information, movie logs, analytics, and privacy choices.",
    },
  ],
});
</script>

<template>
  <div class="flex min-h-screen flex-col bg-base-100">
    <header class="border-b border-base-300">
      <div
        class="container mx-auto flex max-w-3xl items-center justify-between px-4 py-4"
      >
        <NuxtLink class="text-lg font-semibold" to="/">
          Basement of Stinkology
        </NuxtLink>
        <NuxtLink class="link text-sm" to="/sign-in">Sign in</NuxtLink>
      </div>
    </header>

    <main class="container mx-auto max-w-3xl flex-1 px-4 py-10">
      <article class="prose max-w-none">
        <h1>Privacy notice</h1>
        <p class="text-sm opacity-70">Effective December 22, 2026</p>

        <p>
          This notice explains what Basement of Stinkology collects, why, and
          the choices you have. It covers basementofstinkology.app only.
        </p>

        <h2>Who is responsible</h2>
        <p>
          This app is run by Christopher Dierkens in Ohio, United States. For
          privacy questions or requests, email
          <a href="mailto:cjdierkens@gmail.com">cjdierkens@gmail.com</a>.
        </p>

        <h2>Information we collect</h2>
        <ul>
          <li>
            <strong>Account information.</strong> When you sign in with email,
            Firebase Authentication handles your email address and password or
            sign-in link. When you choose Google sign-in, Google provides your
            name, email address, and profile image. Your profile can also
            include a nickname and avatar. We store your email verification
            status and role.
          </li>
          <li>
            <strong>App content.</strong> We store the content you create or
            save, such as movie logs, watchlists, events, and active event data.
          </li>
          <li>
            <strong>Service emails.</strong> We use Mailjet to send account
            emails such as sign-in links, email verification, and password
            resets.
          </li>
          <li>
            <strong>Analytics.</strong> Self-hosted Umami records page views,
            the referring page, browser, operating system, device type, screen
            size, language, approximate location derived from your IP address,
            performance measurements, error details, and actions such as logging
            a movie, adding a watchlist item, creating an event, and picking an
            event movie. Search query strings are excluded from stored page
            paths so sign-in and reset tokens are not captured.
          </li>
          <li>
            <strong>Hosting logs.</strong> Our hosting providers may keep
            standard request logs, including IP addresses, for security and
            operations.
          </li>
        </ul>

        <h2>How analytics works</h2>
        <p>
          Umami does not set cookies, store a persistent identifier in your
          browser, or track you across other websites. To group visits, our
          server turns your IP address and user agent into a rotating salted
          hash. The raw IP address is not stored in the analytics database. Each
          site has its own analytics ID, so visits are not linked across my
          other sites. Error reports are scrubbed for common sensitive values
          such as email addresses and tokens before they are sent.
        </p>
        <p>
          I use this data to understand how the app is used, keep it fast and
          reliable, and fix problems. I do not sell personal information, share
          it for cross-context behavioral advertising, or use it for targeted
          advertising.
        </p>

        <h2>Cookies and browser storage</h2>
        <p>
          This app sets cookies only for authentication and security. NextAuth
          uses a session cookie and CSRF and callback cookies, which are
          strictly necessary for signing in and keeping you signed in. Umami
          reads a single browser setting, <code>umami.disabled</code>, only to
          honor an analytics opt-out if one has been saved. There are no
          advertising pixels or third-party analytics scripts on this app.
        </p>
        <p>
          I do not currently respond to browser Do Not Track signals. Because
          analytics here does not follow you across sites, there is no
          cross-site profile to turn off. You can object to analytics at any
          time by emailing me.
        </p>

        <h2>Legal bases and retention</h2>
        <p>
          If you are in the EU or UK, I process account and app content to
          provide the service you request and to perform our agreement. I rely
          on my legitimate interest in running, securing, and improving the app
          for analytics and hosting logs, and in answering you when you email
          me. You have the right to object to processing based on legitimate
          interests.
        </p>
        <p>
          Account information and app content are kept while your account is
          active. If you ask me to delete your account, I will delete or
          anonymize the associated content unless I need to keep something for
          legal or security reasons. Analytics events are kept only as long as
          they are useful for understanding app usage and performance, and are
          reviewed at least once a year. Hosting logs are kept for a short
          period set by the hosting provider.
        </p>

        <h2>Service providers and transfers</h2>
        <p>
          The app runs on Google Cloud, with Firebase Authentication and Google
          Cloud Storage, and stores app data in a Google Cloud SQL Postgres
          database. Mailjet delivers account emails, and analytics are stored in
          Umami on Google Cloud with a Neon Postgres database. These providers
          process data on my behalf and are based in or operate from the United
          States. Where personal data is transferred from the EU or UK, I rely
          on the providers' standard contractual clauses and UK addendum.
        </p>

        <h2>Your rights</h2>
        <p>
          Depending on where you live, you may have the right to access,
          correct, delete, restrict, or object to processing of your personal
          data, to data portability, to withdraw consent, and to complain to a
          data protection authority. To make a request, email
          <a href="mailto:cjdierkens@gmail.com">cjdierkens@gmail.com</a>. I may
          ask for information that helps me verify your identity and locate the
          relevant records. Most analytics data is pseudonymous, so I may not be
          able to connect it to you.
        </p>

        <h2>Children</h2>
        <p>
          This app is not directed to children under 13, and I do not knowingly
          collect personal information from them. If you believe a child has
          sent me personal information, email me and I will delete it.
        </p>

        <h2>Changes to this notice</h2>
        <p>
          If the app's data practices change, I will update this page and its
          effective date. Material changes will be described here.
        </p>
      </article>
    </main>

    <footer class="border-t border-base-300 py-4 text-center text-sm">
      <NuxtLink class="link link-hover" to="/">Home</NuxtLink>
      <span aria-hidden="true"> · </span>
      <NuxtLink class="link link-hover" to="/privacy">Privacy</NuxtLink>
    </footer>
  </div>
</template>
