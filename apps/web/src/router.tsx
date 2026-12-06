import { NuqsAdapter } from "nuqs/adapters/react-router/v8";
import {
  Outlet,
  RouterProvider,
  type RouteObject,
  createBrowserRouter,
  useLocation,
} from "react-router";

import { ErrorBoundary } from "@repo/ui/blocks/error-boundary";

import { ShellLayout } from "@/layouts/shell";
import { NotFoundPage } from "@/pages/not-found";

// A board keeps its filters in the address (nuqs), and the adapter reads the router, so it sits inside it.
// A page that fails to render shows a message instead of a blank screen; moving to another page clears it.
export function Root() {
  const { pathname } = useLocation();
  return (
    <NuqsAdapter>
      <ErrorBoundary key={pathname}>
        <Outlet />
      </ErrorBoundary>
    </NuqsAdapter>
  );
}

function Loading() {
  return (
    <p role="status" className="p-6 text-sm text-muted-foreground">
      Loading�
    </p>
  );
}

// Each page is its own chunk, fetched when its address is opened.
export const routeObjects: RouteObject[] = [
  {
    element: <Root />,
    HydrateFallback: Loading,
    children: [
      {
        path: "/",
        lazy: async () => ({
          Component: (await import("@/pages/landing")).LandingPage,
        }),
      },
      {
        path: "/sign-in",
        lazy: async () => ({
          Component: (await import("@/pages/sign-in")).SignInPage,
        }),
      },
      {
        path: "/sign-up",
        lazy: async () => ({
          Component: (await import("@/pages/sign-up")).SignUpPage,
        }),
      },
      {
        element: <ShellLayout />,
        children: [
          {
            path: "/dashboard",
            lazy: async () => ({
              Component: (await import("@/pages/dashboard")).DashboardPage,
            }),
          },
          {
            path: "/board/:boardId",
            lazy: async () => ({
              Component: (await import("@/pages/board")).BoardPage,
            }),
          },
          {
            path: "/my-tasks",
            lazy: async () => ({
              Component: (await import("@/pages/my-tasks")).MyTasksPage,
            }),
          },
          {
            path: "/calendar",
            lazy: async () => ({
              Component: (await import("@/pages/calendar")).CalendarPage,
            }),
          },
          {
            path: "/team",
            lazy: async () => ({
              Component: (await import("@/pages/team")).TeamPage,
            }),
          },
          {
            path: "/settings",
            lazy: async () => ({
              Component: (await import("@/pages/settings")).SettingsPage,
            }),
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

const router = createBrowserRouter(routeObjects);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
