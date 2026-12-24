import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultNotFoundComponent: () => (
      <main className="grid min-h-dvh place-items-center p-6 text-xl">
        There's nothing at this address.
      </main>
    ),
    defaultErrorComponent: ({ reset }) => (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-xl">
        Something went wrong.
        <button type="button" className="underline" onClick={reset}>
          Try again
        </button>
      </main>
    ),
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
