"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { Surface } from "@/components/ui/surface";
import { KnowledgeIcon } from "@/features/knowledge/components/knowledge-icon";
import type { PublicKnowledgeTreeResult } from "@/features/knowledge/server/public-repository";
import { getBreadcrumbTrail } from "@/features/knowledge/tree-utils";
import type {
  KnowledgeNoteRecord,
  KnowledgeTreeNode,
} from "@/features/knowledge/types";

function filterPublicTree(
  tree: readonly KnowledgeTreeNode[],
  query: string,
): KnowledgeTreeNode[] {
  if (!query) return [...tree];
  const lowered = query.toLowerCase();

  const walk = (node: KnowledgeTreeNode): KnowledgeTreeNode | null => {
    const matchesSelf =
      node.title.toLowerCase().includes(lowered) ||
      (node.description?.toLowerCase().includes(lowered) ?? false) ||
      node.body.toLowerCase().includes(lowered);
    const matchingChildren = node.children
      .map(walk)
      .filter((child): child is KnowledgeTreeNode => child !== null);

    if (matchesSelf || matchingChildren.length > 0) {
      return { ...node, children: matchingChildren };
    }
    return null;
  };

  return tree
    .map(walk)
    .filter((node): node is KnowledgeTreeNode => node !== null);
}

function ExplorerBranchItem({
  node,
  allNodes,
  depth,
  expandedIds,
  selectedId,
  hasSearch,
  onToggle,
  onSelect,
}: {
  node: KnowledgeTreeNode;
  allNodes: readonly KnowledgeNoteRecord[];
  depth: number;
  expandedIds: ReadonlySet<string>;
  selectedId: string | null;
  hasSearch: boolean;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = hasSearch || expandedIds.has(node.id);
  const isSelected = selectedId === node.id;
  const breadcrumbs = hasSearch ? getBreadcrumbTrail(allNodes, node.id) : [];

  return (
    <li className="knowledge-explorer__item">
      <div
        className={`knowledge-explorer__row archive-surface${
          isSelected ? " is-selected" : ""
        }`}
        style={{ marginLeft: `${Math.min(depth, 5) * 1.25}rem` }}
      >
        <button
          aria-expanded={hasChildren ? isExpanded : undefined}
          aria-label={
            hasChildren
              ? `${isExpanded ? "Collapse" : "Expand"} ${node.title}`
              : `${node.title} branch`
          }
          className="knowledge-explorer__toggle"
          disabled={!hasChildren}
          onClick={() => onToggle(node.id)}
          type="button"
        >
          {hasChildren ? (isExpanded ? "▾" : "▸") : "·"}
        </button>

        <button
          className="knowledge-explorer__preview-trigger"
          onClick={() => onSelect(node.id)}
          type="button"
        >
          <span className="knowledge-explorer__title-line">
            <KnowledgeIcon className="knowledge-explorer__icon" icon={node.icon} />
            <strong>{node.title}</strong>
            <span className="knowledge-explorer__counts">
              {node.children.length > 0 && (
                <span>
                  {node.children.length}{" "}
                  {node.children.length === 1 ? "sub-branch" : "sub-branches"}
                </span>
              )}
              {node.references.length > 0 && (
                <span>
                  {node.references.length}{" "}
                  {node.references.length === 1 ? "ref" : "refs"}
                </span>
              )}
            </span>
          </span>

          {hasSearch && breadcrumbs.length > 1 && (
            <span className="knowledge-explorer__trail">
              {breadcrumbs.map((crumb) => crumb.title).join(" / ")}
            </span>
          )}

          {node.description && (
            <span className="knowledge-explorer__desc">{node.description}</span>
          )}
        </button>

        <Link
          className="knowledge-explorer__open-link"
          href={`/knowledge/${node.slug}`}
        >
          Explore →
        </Link>
      </div>

      {hasChildren && isExpanded && (
        <ul className="knowledge-explorer__children">
          {node.children.map((child) => (
            <ExplorerBranchItem
              allNodes={allNodes}
              depth={depth + 1}
              expandedIds={expandedIds}
              hasSearch={hasSearch}
              key={child.id}
              node={child}
              onSelect={onSelect}
              onToggle={onToggle}
              selectedId={selectedId}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function KnowledgeExplorer({
  result,
}: {
  result: PublicKnowledgeTreeResult;
}) {
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    result.status === "ready"
      ? new Set(result.tree.map((root) => root.id))
      : new Set(),
  );
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    result.status === "ready" && result.tree[0] ? result.tree[0].id : null,
  );

  const visibleTree = useMemo(() => {
    if (result.status !== "ready") return [];
    return filterPublicTree(result.tree, search.trim());
  }, [result, search]);

  const selectedNode = useMemo(() => {
    if (result.status !== "ready" || !selectedId) return null;
    return result.nodes.find((node) => node.id === selectedId) ?? null;
  }, [result, selectedId]);

  const selectedBreadcrumbs = useMemo(() => {
    if (result.status !== "ready" || !selectedNode) return [];
    return getBreadcrumbTrail(result.nodes, selectedNode.id);
  }, [result, selectedNode]);

  const toggleNode = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <main className="section-page knowledge-explorer">
      <PageContainer>
        <header className="section-page__heading">
          <p className="page-eyebrow">ARCHIVE SECTION / KNOWLEDGE</p>
          <h1 className="page-title">Knowledge Archive</h1>
          <p className="knowledge-explorer__intro">
            A structured, evolving knowledge tree of concepts, system architectures,
            and curated external references.
          </p>
        </header>

        {result.status !== "ready" ? (
          <Surface className="section-placeholder">
            <p className="section-placeholder__message" role="status">
              Knowledge archive is temporarily unavailable.
            </p>
          </Surface>
        ) : result.nodes.length === 0 ? (
          <Surface className="section-placeholder">
            <p className="section-placeholder__message" role="status">
              No published knowledge branches are available yet.
            </p>
          </Surface>
        ) : (
          <>
            <div className="knowledge-explorer__toolbar">
              <label className="knowledge-explorer__search">
                <span className="sr-only">Search knowledge archive</span>
                <input
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search branches, topics, or notes…"
                  type="search"
                  value={search}
                />
              </label>

              <div className="knowledge-explorer__toolbar-actions">
                <button
                  className="achievement-admin-text-button"
                  onClick={() =>
                    setExpandedIds(new Set(result.nodes.map((node) => node.id)))
                  }
                  type="button"
                >
                  Expand all
                </button>
                <button
                  className="achievement-admin-text-button"
                  onClick={() => setExpandedIds(new Set())}
                  type="button"
                >
                  Collapse all
                </button>
              </div>
            </div>

            <div className="knowledge-explorer__layout">
              <section aria-label="Knowledge hierarchy">
                {visibleTree.length === 0 ? (
                  <Surface className="section-placeholder">
                    <p className="section-placeholder__message" role="status">
                      No published branches match “{search.trim()}”.
                    </p>
                  </Surface>
                ) : (
                  <ul className="knowledge-explorer__list">
                    {visibleTree.map((node) => (
                      <ExplorerBranchItem
                        allNodes={result.nodes}
                        depth={0}
                        expandedIds={expandedIds}
                        hasSearch={search.trim().length > 0}
                        key={node.id}
                        node={node}
                        onSelect={setSelectedId}
                        onToggle={toggleNode}
                        selectedId={selectedId}
                      />
                    ))}
                  </ul>
                )}
              </section>

              {selectedNode && (
                <aside
                  aria-label="Selected branch summary"
                  className="knowledge-explorer__inspector"
                >
                  <Surface className="knowledge-explorer__inspector-card">
                    <nav
                      aria-label="Selected branch breadcrumb"
                      className="knowledge-breadcrumbs"
                    >
                      {selectedBreadcrumbs.map((crumb, index) => (
                        <span key={crumb.id}>
                          {index > 0 && " / "}
                          <Link href={`/knowledge/${crumb.slug}`}>
                            {crumb.title}
                          </Link>
                        </span>
                      ))}
                    </nav>

                    <h2 className="knowledge-explorer__inspector-title">
                      {selectedNode.title}
                    </h2>
                    {selectedNode.description && (
                      <p className="knowledge-explorer__inspector-desc">
                        {selectedNode.description}
                      </p>
                    )}
                    {selectedNode.body && (
                      <p className="knowledge-explorer__inspector-excerpt">
                        {selectedNode.body.slice(0, 320)}
                        {selectedNode.body.length > 320 ? "…" : ""}
                      </p>
                    )}

                    {selectedNode.references.length > 0 && (
                      <div className="knowledge-explorer__inspector-refs">
                        <h3>References ({selectedNode.references.length})</h3>
                        <ul>
                          {selectedNode.references.slice(0, 4).map((ref) => (
                            <li key={ref.id}>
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
                      </div>
                    )}

                    <Link
                      className="admin-action-button"
                      href={`/knowledge/${selectedNode.slug}`}
                    >
                      Open branch details
                    </Link>
                  </Surface>
                </aside>
              )}
            </div>
          </>
        )}
      </PageContainer>
    </main>
  );
}
