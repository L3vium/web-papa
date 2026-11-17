/**
 * Phase 2 — éditeur : menu d'insertion rapide (touche « / » ou bouton « Insérer ») — filtrable au clavier.
 */
import {
  BarChart3,
  ChevronsUpDown,
  CircleHelp,
  Heading1,
  Heading2,
  ImagePlus,
  List,
  MessageSquareQuote,
  MonitorPlay,
  PenLine,
  Shapes,
  Sheet,
  Table,
  Type,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DeckElementKind } from "@shared/deck";
import { cx } from "~/components/ui";

export interface InsertItem {
  id: string;
  kind: DeckElementKind;
  preset?: "title" | "subtitle" | "bullets";
  label: string;
  hint: string;
  icon: LucideIcon;
  keywords: string;
}

export const INSERT_ITEMS: InsertItem[] = [
  { id: "title", kind: "text", preset: "title", label: "Titre", hint: "Grand titre de slide", icon: Heading1, keywords: "titre heading h1" },
  { id: "subtitle", kind: "text", preset: "subtitle", label: "Sous-titre", hint: "Texte d'accroche", icon: Heading2, keywords: "sous-titre subtitle" },
  { id: "text", kind: "text", label: "Texte", hint: "Paragraphe (Markdown)", icon: Type, keywords: "texte paragraphe text" },
  { id: "bullets", kind: "text", preset: "bullets", label: "Liste à puces", hint: "Points clés", icon: List, keywords: "liste puces bullets" },
  { id: "image", kind: "image", label: "Image", hint: "PNG, JPEG, WebP, GIF…", icon: ImagePlus, keywords: "image photo picture" },
  { id: "shape", kind: "shape", label: "Forme", hint: "Rectangle, ellipse, flèche…", icon: Shapes, keywords: "forme shape rectangle flèche ligne" },
  { id: "table", kind: "table", label: "Tableau", hint: "Lignes et colonnes", icon: Table, keywords: "tableau table" },
  { id: "chart", kind: "chart", label: "Graphique", hint: "Barres, courbes, secteurs", icon: BarChart3, keywords: "graphique chart données stats courbe" },
  { id: "callout", kind: "callout", label: "Encadré", hint: "À retenir, attention…", icon: MessageSquareQuote, keywords: "encadré callout note retenir" },
  { id: "accordion", kind: "accordion", label: "Menu déroulant", hint: "Sections dépliables", icon: ChevronsUpDown, keywords: "accordéon menu déroulant dropdown" },
  { id: "youtube", kind: "youtube", label: "Vidéo YouTube", hint: "Lien youtube.com / youtu.be", icon: MonitorPlay, keywords: "youtube vidéo video" },
  { id: "sheet", kind: "sheet", label: "Tableur", hint: "Cellules et formules", icon: Sheet, keywords: "tableur excel sheet formules calcul" },
  { id: "input", kind: "input", label: "Champ de saisie", hint: "Réponse libre de l'apprenant", icon: PenLine, keywords: "saisie input réponse" },
  { id: "check", kind: "check", label: "Question d'entraînement", hint: "QCM corrigé immédiatement", icon: CircleHelp, keywords: "qcm question quiz check" },
];

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function QuickInsert({ onPick, onClose }: { onPick: (item: InsertItem) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const items = useMemo(() => {
    const n = norm(q.trim());
    return n ? INSERT_ITEMS.filter((i) => norm(`${i.label} ${i.keywords}`).includes(n)) : INSERT_ITEMS;
  }, [q]);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => setActive(0), [q]);

  return (
    <div className="w-80 overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-ink-200" role="dialog" aria-label="Insérer un élément">
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Insérer… (titre, graphique, tableur)"
        role="combobox"
        aria-expanded
        aria-controls={listId}
        aria-activedescendant={items[active] ? `${listId}-${items[active]!.id}` : undefined}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(items.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter" && items[active]) {
            e.preventDefault();
            onPick(items[active]!);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
        className="block w-full border-0 border-b border-ink-100 px-3 py-2.5 text-sm focus:ring-0"
      />
      <ul id={listId} role="listbox" className="max-h-80 overflow-y-auto p-1">
        {items.map((it, i) => (
          <li
            key={it.id}
            id={`${listId}-${it.id}`}
            role="option"
            aria-selected={i === active}
            onMouseEnter={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(it)}
            className={cx("flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2", i === active ? "bg-brand-50" : "")}
          >
            <span className="flex size-8 items-center justify-center rounded-md bg-ink-100 text-ink-700">
              <it.icon className="size-4" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-medium text-ink-900">{it.label}</span>
              <span className="block text-xs text-ink-500">{it.hint}</span>
            </span>
          </li>
        ))}
        {!items.length && <li className="px-3 py-4 text-center text-sm text-ink-500">Aucun élément.</li>}
      </ul>
    </div>
  );
}
