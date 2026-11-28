import type { ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { HubCard, HubCardGrid } from "@/components/HubCard";

export interface ToolHubItem {
  icon: string;
  title: string;
  description: string;
  to: string;
}

interface ToolHubLayoutProps {
  title: string;
  subtitle?: string;
  items: ToolHubItem[];
  action?: ReactNode;
}

/** Standard hub page for a product module (tile grid with DaisyUI cards). */
export function ToolHubLayout({ title, subtitle, items, action }: ToolHubLayoutProps) {
  const router = useRouter();

  return (
    <div dir="ltr" className="text-left">
      <PageHeader title={title} subtitle={subtitle} action={action} />
      <HubCardGrid>
        {items.map((item) => (
          <HubCard
            key={item.to}
            icon={item.icon}
            title={item.title}
            onClick={() => router.navigate({ to: item.to })}
          />
        ))}
      </HubCardGrid>
    </div>
  );
}
