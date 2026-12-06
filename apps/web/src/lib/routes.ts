/** Where a signed-in person lands: after signing in or up, and from the public pages. */
export const APP_HOME = "/dashboard";

export type RouteAccess = "public" | "signed-in";

export type RouteEntry = {
  path: string;
  label: string;
  /** The path of the page this one belongs under; null for a top-level page. */
  parent: string | null;
  access: RouteAccess;
  /** Shown as an item of the sidebar. */
  nav: boolean;
};

/**
 * Every page of the app with its label, its parent and who may open it.
 * The router and the sidebar are built from it, and a test fails when a route is missing here or has no way in.
 */
export const routeList: readonly RouteEntry[] = [
  { path: "/", label: "Home", parent: null, access: "public", nav: false },
  {
    path: "/sign-in",
    label: "Sign in",
    parent: "/",
    access: "public",
    nav: false,
  },
  {
    path: "/sign-up",
    label: "Sign up",
    parent: "/",
    access: "public",
    nav: false,
  },
  {
    path: "/dashboard",
    label: "Home",
    parent: null,
    access: "signed-in",
    nav: true,
  },
  {
    path: "/board/:boardId",
    label: "Board",
    parent: "/dashboard",
    access: "signed-in",
    nav: false,
  },
  {
    path: "/my-tasks",
    label: "My tasks",
    parent: "/dashboard",
    access: "signed-in",
    nav: true,
  },
  {
    path: "/calendar",
    label: "Calendar",
    parent: "/dashboard",
    access: "signed-in",
    nav: true,
  },
  {
    path: "/team",
    label: "Team",
    parent: "/dashboard",
    access: "signed-in",
    nav: true,
  },
  {
    path: "/settings",
    label: "Settings",
    parent: "/dashboard",
    access: "signed-in",
    nav: true,
  },
];
