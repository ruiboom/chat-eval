import { ProjectNav } from "@/components/layout/project-nav";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <div className="min-h-screen">
      <ProjectNav projectId={projectId} />
      <main className="mx-auto max-w-6xl p-8">{children}</main>
    </div>
  );
}
