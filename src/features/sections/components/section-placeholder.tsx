import { PageContainer } from "@/components/site-shell/page-container";
import { Surface } from "@/components/ui/surface";

type SectionPlaceholderProps = {
  title: string;
};

export function SectionPlaceholder({ title }: SectionPlaceholderProps) {
  return (
    <main className="section-page">
      <PageContainer>
        <header className="section-page__heading">
          <p className="page-eyebrow">ARCHIVE SECTION</p>
          <h1 className="page-title">{title}</h1>
        </header>
        <Surface className="section-placeholder">
          <p className="section-placeholder__message" role="status">
            This section is not available yet.
          </p>
        </Surface>
      </PageContainer>
    </main>
  );
}