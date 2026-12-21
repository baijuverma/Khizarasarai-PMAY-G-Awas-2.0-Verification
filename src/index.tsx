import { Router } from "@solidjs/router";
import { ErrorBoundary, Suspense } from "solid-js";
import { render } from "solid-js/web";
import routes from "~solid-pages";
import "@app/styles/app.css";

// Post-deploy stale lazy-chunk recovery (GitHub Pages / mobile safe; 15s cooldown prevents reload loops)
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    const key = "freeweb_chunk_reload_ts";
    const last = Number(sessionStorage.getItem(key) || "0");
    if (Date.now() - last > 15_000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  });
}

function RouteErrorFallback(props: { reset: () => void }) {
  return (
    <div class="flex min-h-svh flex-col items-center justify-center gap-3 overflow-x-clip p-6 text-center">
      <p class="text-sm font-medium text-red-700">कुछ तकनीकी त्रुटि आ गई है। कृपया पुनः लोड करें।</p>
      <button
        type="button"
        onClick={props.reset}
        class="min-h-11 rounded-md border border-stone-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-stone-100"
      >
        Reload View
      </button>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary fallback={(_err, reset) => <RouteErrorFallback reset={reset} />}>
      <Router
        base={import.meta.env.BASE_URL}
        root={(props) => (
          <ErrorBoundary fallback={(_err, reset) => <RouteErrorFallback reset={reset} />}>
            <Suspense
              fallback={<div class="min-h-svh p-6 text-sm text-neutral-500">Loading...</div>}
            >
              {props.children}
            </Suspense>
          </ErrorBoundary>
        )}
      >
        {routes}
      </Router>
    </ErrorBoundary>
  );
}

const root = document.getElementById("root");
if (root) {
  render(() => <App />, root);
}
