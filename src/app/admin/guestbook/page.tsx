import { VisitorAnalyticsDashboard } from "@/features/visitor-intelligence/components/visitor-analytics-dashboard";
import { getVisitorAnalyticsData } from "@/features/visitor-intelligence/server/admin-repository";
import { getVisitorRetentionDays } from "@/features/visitor-intelligence/server/service-client";

type AdminGuestbookPageProps = {
  searchParams: Promise<{
    page?: string | string[];
    search?: string | string[];
    device?: string | string[];
    identity?: string | string[];
    browser?: string | string[];
    notice?: string | string[];
  }>;
};

export const dynamic = "force-dynamic";

export default async function AdminGuestbookPage({
  searchParams,
}: AdminGuestbookPageProps) {
  const query = await searchParams;
  const data = await getVisitorAnalyticsData(query);
  const notice = Array.isArray(query.notice) ? query.notice[0] : query.notice;

  return (
    <VisitorAnalyticsDashboard
      data={data}
      notice={notice}
      retentionDays={getVisitorRetentionDays()}
    />
  );
}
