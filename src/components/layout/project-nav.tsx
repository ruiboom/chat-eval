"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Database, GitBranch, BarChart3, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

interface ProjectNavProps {
  projectId: string;
}

const navItems = [
  { label: "Overview", href: "", icon: Settings },
  { label: "Data", href: "/data", icon: Database },
  { label: "Pipeline", href: "/pipeline", icon: GitBranch },
  { label: "Results", href: "/results", icon: BarChart3 },
];

export function ProjectNav({ projectId }: ProjectNavProps) {
  const pathname = usePathname();
  const basePath = `/projects/${projectId}`;

  return (
    <nav className="border-b bg-background">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-8">
        <Link
          href="/"
          className="flex items-center gap-1 py-3 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Projects
        </Link>
        <div className="flex gap-1">
          {navItems.map((item) => {
            const href = `${basePath}${item.href}`;
            const isActive =
              item.href === ""
                ? pathname === basePath
                : pathname.startsWith(href);

            return (
              <Link
                key={item.href}
                href={href}
                className={cn(
                  "flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors",
                  isActive
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
