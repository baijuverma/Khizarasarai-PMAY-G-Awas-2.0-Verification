import type { JSX } from "solid-js";

export function WelcomeCard(): JSX.Element {
  return (
    <section
      class="rounded-xl border border-neutral-200 bg-white p-6 shadow-xs"
      data-ui="home-welcome-card"
    >
      <h1 class="text-2xl font-bold text-balance text-neutral-900">
        FreeWeb Vertical-Slice FSD Starter
      </h1>
      <p class="mt-2 text-sm text-pretty text-neutral-600">
        Clean 4-layer architecture ready for Firebase or Cloudflare D1, deployed on Cloudflare Pages
        or GitHub Pages.
      </p>
    </section>
  );
}
