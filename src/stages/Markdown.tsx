import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type HNode = { type: string; value?: string; tagName?: string; properties?: object; children?: HNode[] };
/** The intent editor's underline is `<u>`. It is the only HTML that is honoured; anything else stays visible as text. */
function underline() {
  const walk = (n: HNode) => {
    if (!n.children) return;
    const out: HNode[] = [];
    for (const c of n.children) {
      const open = out.findLastIndex((x) => x.type === 'raw' && x.value === '<u>');
      if (c.type === 'raw' && c.value === '</u>' && open >= 0) out.push({ type: 'element', tagName: 'u', properties: {}, children: out.splice(open).slice(1) });
      else { walk(c); out.push(c); }
    }
    n.children = out;
  };
  return walk;
}

let drawn = 0;
function Diagram({ code }: { code: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    void import('mermaid').then(async ({ default: m }) => {
      m.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', suppressErrorRendering: true });
      const r = await m.render(`diagram-${++drawn}`, code);
      if (live) setSvg(r.svg);
    }).catch(() => { /* the source stays readable */ });
    return () => { live = false; };
  }, [code]);
  // Mermaid cleans the SVG itself in strict mode.
  return svg ? <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} /> : <pre><code>{code}</code></pre>;
}

/** Agent-written text: no raw HTML, no remote images, links only to the web. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[underline as never]} components={{
        a: ({ href, children }) => (/^https?:/.test(href ?? '') ? <a href={href} target="_blank" rel="noreferrer">{children}</a> : <span>{children}</span>),
        img: ({ alt }) => <em>[image: {alt || 'no description'}]</em>,
        table: ({ children }) => <div className="table"><table>{children}</table></div>,
        pre: ({ children, node }) => {
          const code = node?.children[0] as unknown as { properties?: { className?: string[] }; children?: { value?: string }[] } | undefined;
          return code?.properties?.className?.includes('language-mermaid') ? <Diagram code={code.children?.[0]?.value ?? ''} /> : <pre>{children}</pre>;
        },
      }}>{text}</ReactMarkdown>
    </div>
  );
}
