import { KnowledgeStudio } from "@/features/knowledge/components/knowledge-studio";
import { getAdminKnowledgeData } from "@/features/knowledge/server/admin-repository";

export default async function AdminKnowledgePage() {
  const data = await getAdminKnowledgeData();
  return <KnowledgeStudio data={data} />;
}
