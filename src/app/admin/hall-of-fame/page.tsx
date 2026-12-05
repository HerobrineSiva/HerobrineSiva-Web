import { HallOfFameStudio } from "@/features/hall-of-fame/components/hall-of-fame-studio";
import { getHallOfFameAdminData } from "@/features/hall-of-fame/server/admin-repository";

export default async function AdminHallOfFamePage() {
  const data = await getHallOfFameAdminData();
  return <HallOfFameStudio data={data} />;
}
