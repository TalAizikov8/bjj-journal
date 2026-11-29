import { cookies } from "next/headers";
import { Shell } from "@/components/shell";
import { readerContext } from "@/lib/guard";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, settings } = await readerContext();
  const collapsed = (await cookies()).get("sidebar")?.value === "1";
  return (
    <Shell siteName={settings.siteName} user={user} collapsedDefault={collapsed}>
      {children}
    </Shell>
  );
}
