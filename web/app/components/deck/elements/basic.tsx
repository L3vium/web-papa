/**
 * Éléments « statiques » du canevas : texte, image, forme, tableau, encadré.
 * Toutes les dimensions sont en pixels virtuels du canevas 1920×1080 (mis à l'échelle par DeckStage).
 */
import { ImageOff, Info, KeyRound, TriangleAlert, CircleCheck } from "lucide-react";
import { useId, type CSSProperties } from "react";
import type { DeckElement, DeckElementKind } from "@shared/deck";
import { Markdown } from "~/components/Markdown";
import { cx } from "~/components/ui";
import { useDeckContext } from "../context";
import { useStorageUrl } from "../hooks";

export type El<K extends DeckElementKind> = Extract<DeckElement, { kind: K }>;

const FONT: Record<string, string> = {
  display: "var(--font-display)",
  body: "var(--font-sans)",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
};
const WEIGHT: Record<string, number> = { regular: 400, medium: 500, bold: 700 };
const VALIGN: Record<string, CSSProperties["justifyContent"]> = { top: "flex-start", middle: "center", bottom: "flex-end" };

export function TextElement({ el }: { el: El<"text"> }) {
  const { theme } = useDeckContext();
  const s = el.style;
  return (
    <div
      className="flex size-full flex-col overflow-hidden"
      style={{
        justifyContent: VALIGN[s.valign ?? "top"],
        textAlign: s.align ?? "left",
        fontFamily: FONT[s.font ?? "body"],
        fontSize: s.size ?? 36,
        fontWeight: WEIGHT[s.weight ?? "regular"],
        color: s.color ?? theme.text,
        lineHeight: s.font === "display" ? 1.15 : 1.35,
        ["--deck-accent" as string]: theme.accent,
      }}
    >
      <Markdown className="deck-md">{el.md}</Markdown>
    </div>
  );
}

export function ImageElement({ el }: { el: El<"image"> }) {
  const { url, error } = useStorageUrl(el.src);
  if (error)
    return (
      <div className="flex size-full items-center justify-center bg-ink-100 text-ink-400" role="img" aria-label={el.alt || "Image indisponible"}>
        <ImageOff style={{ width: 64, height: 64 }} aria-hidden />
      </div>
    );
  if (!url) return <div className="size-full animate-pulse bg-ink-100" aria-hidden />;
  return <img src={url} alt={el.alt} draggable={false} className="size-full select-none" style={{ objectFit: el.fit }} />;
}

export function ShapeElement({ el }: { el: El<"shape"> }) {
  const { theme } = useDeckContext();
  const markerId = useId().replace(/:/g, "");
  const { w, h } = el;
  const sw = el.strokeWidth ?? 0;
  const isLine = el.shape === "line" || el.shape === "arrow";
  const stroke = el.stroke ?? (isLine ? theme.text : undefined);
  const lineWidth = Math.max(sw, 4);
  const fill = isLine ? "none" : (el.fill ?? theme.primary);
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden className="overflow-visible">
      {el.shape === "arrow" && (
        <defs>
          <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={stroke} />
          </marker>
        </defs>
      )}
      {el.shape === "rect" && <rect x={sw / 2} y={sw / 2} width={Math.max(0, w - sw)} height={Math.max(0, h - sw)} fill={fill} stroke={stroke} strokeWidth={sw} />}
      {el.shape === "rounded" && (
        <rect
          x={sw / 2}
          y={sw / 2}
          width={Math.max(0, w - sw)}
          height={Math.max(0, h - sw)}
          rx={Math.min(w, h) * 0.12}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      )}
      {el.shape === "ellipse" && <ellipse cx={w / 2} cy={h / 2} rx={Math.max(0, (w - sw) / 2)} ry={Math.max(0, (h - sw) / 2)} fill={fill} stroke={stroke} strokeWidth={sw} />}
      {isLine && (
        <line
          x1={0}
          y1={h / 2}
          x2={el.shape === "arrow" ? w - lineWidth : w}
          y2={h / 2}
          stroke={stroke}
          strokeWidth={lineWidth}
          strokeLinecap="round"
          markerEnd={el.shape === "arrow" ? `url(#${markerId})` : undefined}
        />
      )}
    </svg>
  );
}

export function TableElement({ el }: { el: El<"table"> }) {
  const { theme } = useDeckContext();
  const [head, ...body] = el.header ? el.rows : [undefined, ...el.rows];
  return (
    <div className="size-full overflow-hidden rounded-[12px] bg-white" style={{ boxShadow: `0 0 0 2px ${theme.primary}22` }}>
      <table className="w-full border-collapse" style={{ fontSize: 26, color: theme.text }}>
        {head && (
          <thead>
            <tr style={{ background: theme.primary, color: "#ffffff" }}>
              {head.cells.map((c, i) => (
                <th key={i} scope="col" className="text-left font-semibold" style={{ padding: "14px 20px" }}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {body.map((r, ri) => (
            <tr key={ri} style={{ background: ri % 2 ? `${theme.primary}0a` : "transparent" }}>
              {r!.cells.map((c, ci) => (
                <td key={ci} style={{ padding: "12px 20px", borderTop: `1px solid ${theme.primary}1f` }}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TONES = {
  info: { bg: "#eef4fb", border: "#4b6a88", fg: "#172c42", Icon: Info, label: "Information" },
  key: { bg: "#ecfdf6", border: "#07916d", fg: "#0b4b3d", Icon: KeyRound, label: "À retenir" },
  warning: { bg: "#fff8e6", border: "#d6a23f", fg: "#5b3d09", Icon: TriangleAlert, label: "Attention" },
  success: { bg: "#effaf3", border: "#16a34a", fg: "#14532d", Icon: CircleCheck, label: "Bonne pratique" },
} as const;

export function CalloutElement({ el }: { el: El<"callout"> }) {
  const t = TONES[el.tone ?? "info"];
  return (
    <div
      className={cx("flex size-full flex-col overflow-hidden")}
      style={{ background: t.bg, color: t.fg, borderLeft: `10px solid ${t.border}`, borderRadius: 16, padding: "28px 34px" }}
      role="note"
      aria-label={el.title || t.label}
    >
      <div className="flex items-center" style={{ gap: 14, marginBottom: 10 }}>
        <t.Icon style={{ width: 36, height: 36, color: t.border, flexShrink: 0 }} aria-hidden />
        <span className="font-semibold" style={{ fontSize: 34 }}>
          {el.title || t.label}
        </span>
      </div>
      <div style={{ fontSize: 28, lineHeight: 1.4 }}>
        <Markdown className="deck-md">{el.md}</Markdown>
      </div>
    </div>
  );
}
