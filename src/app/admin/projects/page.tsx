import { ProjectsStudio } from "@/features/projects/components/projects-studio";
import { getProjectsAdminData } from "@/features/projects/server/admin-repository";

export const dynamic = "force-dynamic";

export default async function AdminProjectsPage() {
  const data = await getProjectsAdminData();
  return <ProjectsStudio data={data} />;
}
