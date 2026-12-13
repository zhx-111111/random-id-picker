import { Outlet } from "react-router-dom";
import { RouteScrollManager } from "./components/common/RouteScrollManager";
import { SiteHeader } from "./components/generated/SiteHeader";
import { SiteFooter } from "./components/generated/SiteFooter";

export function Layout() {
  return (
    <div className="relative flex min-h-screen flex-col bg-[var(--page)] text-[var(--text)]">
      <RouteScrollManager />
      <SiteHeader />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}