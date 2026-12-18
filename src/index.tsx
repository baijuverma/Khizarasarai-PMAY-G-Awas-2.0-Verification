import { Router } from "@solidjs/router";
import { ErrorBoundary, Suspense } from "solid-js";
import { render } from "solid-js/web";
import routes from "~solid-pages";
import "@app/styles/app.css";

function App() {
  return (
    <ErrorBoundary
      fallback={(_err, reset) => (
        <div class="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
          <p class="text-sm font-medium text-red-700">Something went wrong.</p>
          <button
            type="button"
            onClick={reset}
            class="min-h-11 rounded-md border px-4 py-2 text-sm font-medium"
          >
            Reload
          </button>
        </div>
      )}
    >
      <Router
        base={import.meta.env.BASE_URL}
        root={(props) => (
          <Suspense
            fallback={
              <div class="min-h-svh p-6 text-sm text-neutral-500">Loading...</div>
            }
          >
            {props.children}
          </Suspense>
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
