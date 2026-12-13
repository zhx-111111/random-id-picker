import { installMediaSkeletonRuntime } from "./components/common/MediaSkeletonRuntime";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { routes } from "./routes";

import "./index.css";
import { withRouteScroll } from "./components/common/RouteScrollManager";

installMediaSkeletonRuntime();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HelmetProvider>
      <RouterProvider router={createBrowserRouter(withRouteScroll(routes))} />
    </HelmetProvider>
  </StrictMode>,
);
