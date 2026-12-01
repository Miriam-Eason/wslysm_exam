import "@/components/arc/foundation.css";
import "./arc-demo.css";

import { requireRole } from "@/lib/auth-guard";
import { ArcDemoAppearanceProvider } from "@/components/ui-demo/banks/arc-demo-theme";

export default async function UiDemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireRole("teacher");

  return <ArcDemoAppearanceProvider>{children}</ArcDemoAppearanceProvider>;
}
