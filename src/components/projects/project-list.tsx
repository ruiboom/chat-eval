"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectCard } from "./project-card";
import { ProjectForm } from "./project-form";
import { DeleteProjectDialog } from "./delete-project-dialog";
import { toast } from "sonner";

interface Project {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export function ProjectList() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editProject, setEditProject] = useState<Project | null>(null);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);

  const fetchProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/projects");
      if (!res.ok) throw new Error("Failed to fetch projects");
      const data = await res.json();
      setProjects(data);
    } catch {
      toast.error("Failed to load projects");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCreate = async (data: { name: string; description: string }) => {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      toast.error("Failed to create project");
      return;
    }
    toast.success("Project created");
    fetchProjects();
  };

  const handleEdit = async (data: { name: string; description: string }) => {
    if (!editProject) return;
    const res = await fetch(`/api/projects/${editProject.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      toast.error("Failed to update project");
      return;
    }
    toast.success("Project updated");
    setEditProject(null);
    fetchProjects();
  };

  const handleDelete = async () => {
    if (!deleteProject) return;
    const res = await fetch(`/api/projects/${deleteProject.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Failed to delete project");
      return;
    }
    toast.success("Project deleted");
    setDeleteProject(null);
    fetchProjects();
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-lg border bg-muted"
          />
        ))}
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Projects</h1>
          <p className="mt-1 text-muted-foreground">
            Manage your chat evaluation projects
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Project
        </Button>
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16">
          <p className="text-lg font-medium">No projects yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first project to get started
          </p>
          <Button className="mt-4" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onEdit={setEditProject}
              onDelete={setDeleteProject}
            />
          ))}
        </div>
      )}

      <ProjectForm
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreate}
        mode="create"
      />

      {editProject && (
        <ProjectForm
          open={true}
          onOpenChange={(open) => !open && setEditProject(null)}
          onSubmit={handleEdit}
          initialData={{
            name: editProject.name,
            description: editProject.description || "",
          }}
          mode="edit"
        />
      )}

      {deleteProject && (
        <DeleteProjectDialog
          open={true}
          onOpenChange={(open) => !open && setDeleteProject(null)}
          projectName={deleteProject.name}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}
