/**
 * Avis des apprenants vérifiés (Phase 3 — exercices) : synthèse, liste, formulaire et modération admin.
 * Écriture exclusivement via les callables submitReview / adminModerateReview.
 */
import { EyeOff, Star } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { REVIEW_TEXT_MAX, type Course } from "@shared/models";
import { Alert, Badge, Button, cx, Field, formatDate, Textarea } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { useReviews } from "./progression";

const fmtAvg = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cx("inline-flex gap-0.5", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cx("size-4", i <= Math.round(value) ? "fill-gold-400 text-gold-500" : "text-ink-200")} />
      ))}
    </span>
  );
}

export function CourseReviews({ courseId, course, canReview, isStaff }: { courseId: string; course: Course; canReview: boolean; isStaff: boolean }) {
  const { user } = useAuth();
  const reviews = useReviews(courseId, isStaff);
  const mine = reviews.data.find((r) => r.id === user?.uid);
  const count = course.ratingCount ?? 0;

  return (
    <section aria-labelledby="avis" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="avis" className="font-display text-2xl font-semibold">
          Avis des apprenants
        </h2>
        {count > 0 && (
          <p className="flex items-center gap-2 text-sm text-ink-700">
            <Stars value={course.ratingAvg ?? 0} />
            <span>
              <strong className="text-ink-900">{fmtAvg(course.ratingAvg ?? 0)}</strong> sur 5 · {count} avis vérifié{count > 1 ? "s" : ""}
            </span>
          </p>
        )}
      </div>

      {canReview && <ReviewForm courseId={courseId} initial={mine ? { rating: mine.rating, text: mine.text } : null} />}

      {reviews.data.length === 0 ? (
        <p className="text-sm text-ink-500">Aucun avis publié pour le moment. Les avis sont réservés aux apprenants inscrits ayant suivi au moins une leçon.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.data.map((r) => (
            <li key={r.id} className={cx("rounded-2xl bg-white p-5 ring-1 ring-ink-100", r.hidden && "opacity-70")}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars value={r.rating} />
                <span className="sr-only">Note : {r.rating} sur 5</span>
                <span className="text-sm font-semibold text-ink-900">{r.displayName}</span>
                <Badge tone="brand">Apprenant vérifié</Badge>
                {r.hidden && (
                  <Badge tone="red">
                    <EyeOff className="size-3" aria-hidden /> Masqué
                  </Badge>
                )}
                <span className="ml-auto text-xs text-ink-500">{r.updatedAt ? formatDate(r.updatedAt) : ""}</span>
              </div>
              {r.text && <p className="mt-2 text-sm whitespace-pre-line text-ink-700">{r.text}</p>}
              {isStaff && <ModerateButton courseId={courseId} uid={r.id} hidden={r.hidden} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewForm({ courseId, initial }: { courseId: string; initial: { rating: number; text: string } | null }) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [text, setText] = useState(initial?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const name = useId();

  useEffect(() => {
    if (initial) {
      setRating(initial.rating);
      setText(initial.text);
    }
  }, [initial?.rating, initial?.text]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (rating < 1) {
      setMsg({ tone: "error", text: "Choisissez une note de 1 à 5." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await callFn("submitReview", { courseId, rating, text: text.trim() });
      setMsg({ tone: "success", text: initial ? "Votre avis a été mis à jour." : "Merci, votre avis est publié." });
    } catch (err) {
      setMsg({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-ink-50/70 p-5 ring-1 ring-ink-100">
      <fieldset>
        <legend className="text-sm font-medium text-ink-800">{initial ? "Modifier votre avis" : "Donner votre avis"} — note sur 5</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <label key={i} className="cursor-pointer rounded p-0.5 focus-within:ring-2 focus-within:ring-brand-500">
              <input type="radio" name={name} value={i} checked={rating === i} onChange={() => setRating(i)} className="sr-only" />
              <Star className={cx("size-6 transition-colors", i <= rating ? "fill-gold-400 text-gold-500" : "text-ink-300 hover:text-gold-400")} aria-hidden />
              <span className="sr-only">
                {i} sur 5
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Commentaire (facultatif)" htmlFor={`${name}-text`} hint={`${text.length}/${REVIEW_TEXT_MAX} caractères`}>
        <Textarea id={`${name}-text`} rows={3} className="min-h-0" maxLength={REVIEW_TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Button type="submit" size="sm" loading={busy}>
        {initial ? "Mettre à jour" : "Publier mon avis"}
      </Button>
    </form>
  );
}

function ModerateButton({ courseId, uid, hidden }: { courseId: string; uid: string; hidden: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-3 flex items-center gap-3">
      <Button
        size="sm"
        variant="ghost"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await callFn("adminModerateReview", { courseId, uid, hidden: !hidden });
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        {hidden ? "Réafficher" : "Masquer"}
      </Button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}
