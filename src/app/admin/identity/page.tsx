import { IdentityStudio } from "@/features/identity/components/identity-studio";
import { getIdentityStudioData } from "@/features/identity/server/admin-repository";

export default async function AdminIdentityPage() {
  const data = await getIdentityStudioData();
  return <IdentityStudio data={data} />;
}
