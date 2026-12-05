import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { Surface } from "@/components/ui/surface";
import { KnowledgeIcon } from "@/features/knowledge/components/knowledge-icon";
import type { PublicKnowledgeBranchDetail } from "@/features/knowledge/server/public-repository";

export function KnowledgeDetail({
  detail,
}: {
  detail: PublicKnowledgeBranchDetail;
}) {
  const { node, breadcrumbs, parent, prevSibling, nextSibling, children } =
    detail;
  const paragraphs = node.body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <main className="section-page knowledge-detail">
      <PageContainer>
        <nav aria-label="Breadcrumb" className="knowledge-breadcrumbs">
          <Link href="/knowledge">Knowledge Archive</Link>
          {breadcrumbs.map((crumb) => (
            <span key={crumb.id}>
              {" / "}
              {crumb.id === node.id ? (
                <span aria-current="page">{crumb.title}</span>
              ) : (
                <Link href={`/knowledge/${crumb.slug}`}>{crumb.title}</Link>
              )}
            </span>
          ))}
        </nav>

        <header className="knowledge-detail__header">
          <div className="knowledge-detail__title-row">
            <span className="knowledge-detail__icon-box">
              <KnowledgeIcon icon={node.icon} />
            </span>
            <div>
              <p className="page-eyebrow">KNOWLEDGE BRANCH</p>
              <h1 className="page-title">{node.title}</h1>
            </div>
          </div>
          {node.description && (
            <p className="knowledge-detail__description">{node.description}</p>
          )}
        </header>

        <div className="knowledge-detail__grid">
          <article className="knowledge-detail__content archive-surface">
            <h2>Notes &amp; Documentation</h2>
            {paragraphs.length === 0 ? (
              <p className="profile-placeholder">
                Detailed notes for this branch have not been documented yet.
              </p>
            ) : (
              <div className="knowledge-detail__body">
                {paragraphs.map((block, index) => (
                  <p key={`${index}-${block.slice(0, 16)}`}>{block}</p>
                ))}
              </div>
            )}
          </article>

          <aside className="knowledge-detail__sidebar">
            <Surface className="knowledge-detail__card">
              <h2>External References</h2>
              {node.references.length === 0 ? (
                <p className="profile-placeholder">
                  No external references attached to this branch.
                </p>
              ) : (
                <ul className="knowledge-detail__ref-list">
                  {node.references.map((ref) => (
                    <li className="knowledge-detail__ref-item" key={ref.id}>
                      <span className="knowledge-detail__ref-type">
                        {ref.resourceType}
                      </span>
                      <a
                        href={ref.url}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {ref.title} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Surface>

            {children.length > 0 && (
              <Surface className="knowledge-detail__card">
                <h2>Child Branches ({children.length})</h2>
                <ul className="knowledge-detail__children-list">
                  {children.map((child) => (
                    <li key={child.id}>
                      <Link href={`/knowledge/${child.slug}`}>
                        <KnowledgeIcon
                          className="knowledge-detail__child-icon"
                          icon={child.icon}
                        />
                        <span>
                          <strong>{child.title}</strong>
                          {child.description && <small>{child.description}</small>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Surface>
            )}
          </aside>
        </div>

        <nav
          aria-label="Knowledge branch navigation"
          className="knowledge-detail__pager"
        >
          <div>
            {parent ? (
              <Link href={`/knowledge/${parent.slug}`}>
                ↑ Parent: {parent.title}
              </Link>
            ) : (
              <Link href="/knowledge">← Back to Knowledge Tree</Link>
            )}
          </div>
          <div className="knowledge-detail__siblings">
            {prevSibling && (
              <Link href={`/knowledge/${prevSibling.slug}`}>
                ← {prevSibling.title}
              </Link>
            )}
            {nextSibling && (
              <Link href={`/knowledge/${nextSibling.slug}`}>
                {nextSibling.title} →
              </Link>
            )}
          </div>
        </nav>
      </PageContainer>
    </main>
  );
}
