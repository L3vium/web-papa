/**
 * Rendu Markdown SÛR pour tout contenu utilisateur (forum) ou éditorial (leçons) :
 * aucun HTML brut (skipHtml), schéma rehype-sanitize, liens externes en nofollow/noopener.
 */
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={className ?? "prose-content"}>
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={{
          a: ({ href, children }) => {
            const external = href && /^https?:\/\//.test(href);
            return (
              <a href={href} {...(external ? { target: "_blank", rel: "nofollow noopener noreferrer ugc" } : {})}>
                {children}
              </a>
            );
          },
          img: ({ alt }) => <span className="text-ink-500">[image : {alt}]</span>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
