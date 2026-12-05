import { getAdminMediaData } from "@/features/media/server/admin-repository";
import { MediaManager } from "@/features/media/components/media-manager";

export default async function AdminMediaPage() {
  const data = await getAdminMediaData();

  if (data.status !== "ready") {
    return (
      <section className="admin-panel" aria-labelledby="media-unavailable-title">
        <p className="page-eyebrow">MODULE / MEDIA LIBRARY</p>
        <h2 id="media-unavailable-title">Media Library unavailable</h2>
        <p role="alert">
          {data.status === "unavailable"
            ? "The authenticated media database is unavailable. No media was changed."
            : "Media records could not be loaded. No media was changed."}
        </p>
      </section>
    );
  }

  return <MediaManager data={data} />;
}
