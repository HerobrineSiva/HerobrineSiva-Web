import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";

export function AccessDenied() {
  return (
    <main className="auth-page">
      <PageContainer>
        <section className="auth-denied archive-surface" aria-labelledby="auth-denied-title">
          <p className="page-eyebrow">ACCESS CONTROL / RESTRICTED</p>
          <h1 className="page-title" id="auth-denied-title">
            Access denied
          </h1>
          <p>
            This archive area is reserved for an authorized owner or
            administrator account.
          </p>
          <Link className="auth-public-link" href="/">
            Return to the public archive
          </Link>
        </section>
      </PageContainer>
    </main>
  );
}