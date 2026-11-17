/**
 * Onglet Retranscription : passage en cours surligné (défilement automatique désactivable),
 * clic sur une phrase = saut dans la vidéo, recherche avec surlignage des occurrences.
 */
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { Fragment, memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { TranscriptSegment } from "@shared/models";
import { activeSegmentIndex } from "@shared/transcript";
import { formatClock, usePlayer, type PlayerStore } from "~/components/player/store";
import { cx, EmptyState } from "~/components/ui";

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Positions [début, fin[ des occurrences de `q` dans `text`, insensibles à la casse et aux accents. */
function findMatches(text: string, q: string): [number, number][] {
  if (!q) return [];
  // La normalisation NFD peut allonger le texte : on travaille caractère par caractère pour garder les index.
  const chars = [...text];
  const folded = chars.map((c) => fold(c));
  const flat = folded.join("");
  const map: number[] = [];
  folded.forEach((f, i) => {
    for (let k = 0; k < f.length; k++) map.push(i);
  });
  const out: [number, number][] = [];
  let from = 0;
  for (;;) {
    const at = flat.indexOf(q, from);
    if (at < 0) break;
    const start = map[at]!;
    const end = (map[at + q.length - 1] ?? start) + 1;
    out.push([chars.slice(0, start).join("").length, chars.slice(0, end).join("").length]);
    from = at + q.length;
  }
  return out;
}

function highlight(text: string, ranges: [number, number][], activeMatch: number | null, offset: number): ReactNode {
  if (!ranges.length) return text;
  const parts: ReactNode[] = [];
  let last = 0;
  ranges.forEach(([a, b], i) => {
    if (a > last) parts.push(text.slice(last, a));
    parts.push(
      <mark key={i} className={cx("transcript-hit", activeMatch === offset + i && "ring-2 ring-gold-500")} data-match={offset + i}>
        {text.slice(a, b)}
      </mark>,
    );
    last = b;
  });
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function TranscriptTab({ store }: { store: PlayerStore }) {
  const segments = usePlayer(store, (s) => s.transcript);
  const ready = usePlayer(store, (s) => s.ready);
  const active = usePlayer(store, (s) => (s.transcript ? activeSegmentIndex(s.transcript, s.currentTime) : -1));
  const [autoScroll, setAutoScroll] = useState(true);
  const [query, setQuery] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);

  const q = fold(query.trim());
  const matches = useMemo(() => (segments && q.length >= 2 ? segments.map((s) => findMatches(s.text, q)) : null), [segments, q]);
  const offsets = useMemo(() => {
    let n = 0;
    return (matches ?? []).map((m) => {
      const o = n;
      n += m.length;
      return o;
    });
  }, [matches]);
  const total = matches ? matches.reduce((s, m) => s + m.length, 0) : 0;

  useEffect(() => setMatchIdx(0), [q]);

  // Défilement du seul conteneur (jamais de la page).
  const scrollTo = (el: HTMLElement | null | undefined) => {
    const box = listRef.current?.parentElement;
    if (!el || !box) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: "smooth" });
  };

  useEffect(() => {
    if (!autoScroll || active < 0 || (matches && total > 0)) return;
    scrollTo(listRef.current?.querySelector<HTMLElement>(`[data-seg="${active}"]`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, autoScroll]);

  useEffect(() => {
    if (total > 0) scrollTo(listRef.current?.querySelector<HTMLElement>(`[data-match="${matchIdx}"]`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchIdx, total]);

  if (!segments?.length)
    return (
      <div className="p-4">
        <EmptyState
          title={ready ? "Retranscription bientôt disponible" : "Chargement de la retranscription…"}
          description={ready ? "Le texte de cette vidéo est en cours de préparation." : undefined}
        />
      </div>
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 border-b border-ink-100 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && total) {
                e.preventDefault();
                setMatchIdx((i) => (i + (e.shiftKey ? total - 1 : 1)) % total);
              }
            }}
            placeholder="Rechercher dans la retranscription"
            aria-label="Rechercher dans la retranscription"
            className="block w-full rounded-lg border-0 bg-ink-50 py-2 pr-8 pl-8 text-sm text-ink-900 ring-1 ring-ink-200 ring-inset placeholder:text-ink-400 focus:bg-white focus:ring-2 focus:ring-brand-500"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-700" aria-label="Effacer la recherche">
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-ink-600">
          {q.length >= 2 ? (
            <span className="flex items-center gap-1" aria-live="polite">
              {total ? `${matchIdx + 1} / ${total} résultat${total > 1 ? "s" : ""}` : "Aucun résultat"}
              {total > 1 && (
                <>
                  <button type="button" className="rounded p-0.5 hover:bg-ink-100" onClick={() => setMatchIdx((i) => (i + total - 1) % total)} aria-label="Résultat précédent">
                    <ChevronUp className="size-3.5" aria-hidden />
                  </button>
                  <button type="button" className="rounded p-0.5 hover:bg-ink-100" onClick={() => setMatchIdx((i) => (i + 1) % total)} aria-label="Résultat suivant">
                    <ChevronDown className="size-3.5" aria-hidden />
                  </button>
                </>
              )}
            </span>
          ) : (
            <span className="text-ink-500">Cliquez sur une phrase pour y accéder.</span>
          )}
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} className="size-3.5 rounded border-ink-300 text-brand-600 focus:ring-brand-500" />
            Défilement auto
          </label>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2" data-scroll-box="">
        <ol ref={listRef} className="relative space-y-0.5">
          {segments.map((s, i) => (
            <Segment
              key={i}
              index={i}
              seg={s}
              active={i === active}
              onSeek={() => store.seek(s.start, { play: true })}
              content={matches ? highlight(s.text, matches[i] ?? [], total ? matchIdx : null, offsets[i] ?? 0) : null}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

const Segment = memo(function Segment({ index, seg, active, onSeek, content }: { index: number; seg: TranscriptSegment; active: boolean; onSeek: () => void; content: ReactNode | null }) {
  return (
    <li data-seg={index}>
      <button
        type="button"
        onClick={onSeek}
        aria-current={active ? "true" : undefined}
        className={cx(
          "group flex w-full gap-3 rounded-md px-2 py-1.5 text-left text-sm leading-relaxed transition-colors",
          active ? "bg-brand-50 text-ink-950 ring-1 ring-brand-200" : "text-ink-700 hover:bg-ink-50",
        )}
      >
        <span className={cx("mt-0.5 shrink-0 text-xs tabular-nums", active ? "font-semibold text-brand-700" : "text-ink-400 group-hover:text-ink-600")}>{formatClock(seg.start)}</span>
        <span className="min-w-0">{content ?? <Fragment>{seg.text}</Fragment>}</span>
      </button>
    </li>
  );
});
