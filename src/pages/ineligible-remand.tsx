import { A } from "@solidjs/router";
import { Show, type JSX } from "solid-js";
import { ArrowLeft, FileText } from "lucide-solid";
import { AuthGate } from "@features/auth-gate";
import { IneligibleRemandView } from "@features/ineligible-remand";
import { bootstrapPortal, portalState } from "@shared/db";
import { ToastContainer } from "@shared/ui";

export default function IneligibleRemandPage(): JSX.Element {
  bootstrapPortal();

  return (
    <>
      <ToastContainer />
      <Show when={portalState.auth} fallback={<AuthGate />}>
        <div class="flex min-h-svh flex-col overflow-x-clip bg-[#f6f7f5]">
          <header class="border-b border-stone-200 bg-white px-4 py-3 shadow-2xs sm:px-6">
            <div class="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-2.5">
                <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-700 text-white">
                  <FileText size={17} aria-hidden="true" />
                </div>
                <div class="min-w-0">
                  <h1 class="truncate text-sm font-extrabold text-stone-900 sm:text-base">
                    अयोग्य परिवार — ग्राम सभा पुनरावलोकन व Remand अभिलेख
                  </h1>
                  <p class="truncate text-[11px] font-medium text-stone-500">
                    प्रखंड: खिजरसराय • जिला: गया • A4 Vector PDF (Ben ID + नाम + REMAND)
                  </p>
                </div>
              </div>
              <A
                href="/"
                class="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3.5 text-xs font-extrabold text-stone-800 transition hover:bg-stone-100"
              >
                <ArrowLeft size={14} class="shrink-0" aria-hidden="true" />
                <span>मुख्य पोर्टल पर वापस जाएं</span>
              </A>
            </div>
          </header>

          <main class="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
            <IneligibleRemandView />
          </main>
        </div>
      </Show>
    </>
  );
}
