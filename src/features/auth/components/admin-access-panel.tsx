import { PageContainer } from "@/components/site-shell/page-container";
import { signOutAction } from "@/features/auth/server/actions";
import type { AuthSession } from "@/features/auth/types";

export function AdminAccessPanel({ session }: { session: AuthSession }) {
  return (
    <main className="auth-page admin-access-page">
      <PageContainer>
        <header className="auth-page__header">
          <p className="page-eyebrow">PRIVATE RECORD / ADMINISTRATION</p>
          <h1 className="page-title">Owner archive</h1>
          <p>This protected area is ready for future archive management.</p>
        </header>
        <section className="admin-access-panel archive-surface" aria-labelledby="admin-access-title">
          <div>
            <p className="page-eyebrow">SESSION VERIFIED</p>
            <h2 id="admin-access-title">Authorized session</h2>
            <p>
              Role: <strong>{session.role}</strong>
            </p>
            <p className="admin-access-panel__note">
              Management tools are not part of this authentication foundation.
            </p>
          </div>
          <form action={signOutAction}>
            <button className="auth-submit auth-submit--secondary" type="submit">
              Sign out
            </button>
          </form>
        </section>
      </PageContainer>
    </main>
  );
}