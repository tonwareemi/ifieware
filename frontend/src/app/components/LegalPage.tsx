import { Link } from "react-router-dom";
import type { LegalBlock, LegalDocument } from "../data/legalContent";

function BrandLogo() {
  return (
    <Link to="/" className="legal-logo" aria-label="ifieware home">
      <span className="legal-logo-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      ifieware
      <span className="legal-logo-period">.</span>
    </Link>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (block.type === "paragraph") {
    return <p>{block.text}</p>;
  }

  if (block.type === "list") {
    return (
      <ul className="legal-list">
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }

  return (
    <div className="legal-table-wrap">
      <table className="legal-table">
        <thead>
          <tr>
            {block.headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map(([left, right]) => (
            <tr key={left}>
              <td>{left}</td>
              <td>{right}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <div className="legal-shell">
      <header className="legal-header">
        <div className="legal-header-inner">
          <BrandLogo />
          <nav className="legal-nav" aria-label="Legal navigation">
            <Link
              to="/terms"
              className={document.slug === "terms" ? "active" : undefined}
            >
              Terms of Service
            </Link>
            <Link
              to="/privacy"
              className={document.slug === "privacy" ? "active" : undefined}
            >
              Privacy Policy
            </Link>
            <Link to="/" className="legal-back">
              Back to home <span aria-hidden="true">↗</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="legal-main">
        <section className="legal-hero">
          <div className="legal-hero-orbit" aria-hidden="true" />
          <div className="legal-eyebrow">{document.eyebrow}</div>
          <h1>{document.title}</h1>
          <div className="legal-meta">
            <span className="legal-pill">
              Effective date: {document.effectiveDate}
            </span>
            {document.status && (
              <span className="legal-pill legal-pill-muted">
                {document.status}
              </span>
            )}
          </div>
        </section>

        <div className="legal-layout">
          <aside className="legal-toc" aria-label="On this page">
            <div className="legal-toc-title">On this page</div>
            <nav>
              {document.sections.map((section, index) => {
                const previousPart =
                  index > 0 ? document.sections[index - 1].part : undefined;
                const showPart = section.part && section.part !== previousPart;
                return (
                  <div key={section.id} className="legal-toc-group">
                    {showPart && (
                      <div className="legal-toc-part">{section.part}</div>
                    )}
                    <a href={`#${section.id}`}>
                      <span>{section.number}.</span>
                      {section.title}
                    </a>
                  </div>
                );
              })}
            </nav>
          </aside>

          <article className="legal-article">
            {document.sections.map((section, index) => {
              const previousPart =
                index > 0 ? document.sections[index - 1].part : undefined;
              const showPart = section.part && section.part !== previousPart;
              return (
                <section key={section.id} className="legal-section">
                  {showPart && (
                    <div className="legal-part-heading">{section.part}</div>
                  )}
                  <h2 id={section.id}>
                    <span className="legal-section-number">
                      {section.number}.
                    </span>
                    {section.title}
                  </h2>
                  <div className="legal-block">
                    {section.blocks.map((block, blockIndex) => (
                      <Block key={blockIndex} block={block} />
                    ))}
                  </div>
                </section>
              );
            })}
          </article>
        </div>
      </main>

      <footer className="legal-footer">
        <div className="legal-footer-inner">
          <BrandLogo />
          <p>Clear terms, calm scheduling.</p>
          <div className="legal-footer-links">
            <Link to="/terms">Terms of Service</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <span>© {new Date().getFullYear()} ifieware</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
