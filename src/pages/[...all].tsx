import { A } from "@solidjs/router";
import type { JSX } from "solid-js";

export default function NotFoundPage(): JSX.Element {
  return (
    <main
      class="flex min-h-svh w-full flex-col items-center justify-center gap-4 overflow-x-clip bg-[#f6f7f5] p-6 text-center"
      data-ui="not-found-page"
    >
      <p class="tabular-nums text-xs font-semibold tracking-widest text-stone-500 uppercase">404</p>
      <h1 class="text-2xl font-extrabold text-balance text-stone-900">पेज नहीं मिला</h1>
      <p class="max-w-md text-sm text-pretty text-stone-600">
        आपने जो लिंक खोला है वह मौजूद नहीं है या बदल दिया गया है। कृपया मुख्य पोर्टल पर वापस जाएं।
      </p>
      <A
        href="/"
        class="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        मुख्य पोर्टल पर वापस जाएं
      </A>
    </main>
  );
}
