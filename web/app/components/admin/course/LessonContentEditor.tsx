import { doc, getDoc, setDoc } from "firebase/firestore";
import { deleteObject, ref, uploadBytesResumable, type UploadTask } from "firebase/storage";
import { Paperclip, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { paths, storagePaths, type LessonContent } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db, storage } from "~/lib/firebase";
import { Markdown } from "~/components/Markdown";
import { Alert, Button, cx, Spinner, Textarea } from "~/components/ui";
import { formatBytes, IconButton, Progress, Section, useAction, useConfirm, useToast } from "~/components/admin/ui";

const MAX_RESOURCE_BYTES = 100 * 1024 * 1024;

/** Types MIME acceptés par storage.rules (resources/…) — déduits de l'extension, le navigateur étant peu fiable (zip sous Windows…). */
const RESOURCE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  zip: "application/zip",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const ACCEPT = Object.keys(RESOURCE_TYPES).map((e) => `.${e}`).join(",");

/** Nom de fichier sûr pour Storage (ASCII, sans espaces) préfixé pour éviter les collisions. */
function safeFileName(name: string) {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "fichier";
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return `${Date.now().toString(36)}-${base}${ext ? `.${ext}` : ""}`;
}

export function LessonContentEditor({ courseId, lessonId, lessonTitle }: { courseId: string; lessonId: string; lessonTitle: string }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exists, setExists] = useState(false);
  const [body, setBody] = useState("");
  const [savedBody, setSavedBody] = useState("");
  const [resources, setResources] = useState<LessonContent["resources"]>([]);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [upload, setUpload] = useState<{ name: string; progress: number; task: UploadTask } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const resourcesRef = useRef(resources);
  resourcesRef.current = resources;
  const { run, isPending } = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const contentRef = () => doc(db(), paths.lessonContent(courseId, lessonId));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    getDoc(contentRef())
      .then((snap) => {
        if (cancelled) return;
        const data = snap.data() as LessonContent | undefined;
        setExists(snap.exists());
        setBody(data?.body ?? "");
        setSavedBody(data?.body ?? "");
        setResources(data?.resources ?? []);
      })
      .catch((err) => !cancelled && setLoadError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonId]);

  // Annule un envoi en cours si l'on change de leçon.
  useEffect(
    () => () => {
      upload?.task.cancel();
    },
    [upload?.task],
  );

  const dirty = body !== savedBody;

  const saveBody = () =>
    run(async () => {
      await setDoc(contentRef(), { body, resources }, { merge: true });
      setSavedBody(body);
      setExists(true);
    }, "Contenu enregistré.", "save");

  const persistResources = async (next: LessonContent["resources"]) => {
    // Seule la liste des ressources est écrite : le texte en cours d'édition n'est pas enregistré à l'insu de l'utilisateur.
    await setDoc(contentRef(), exists ? { resources: next } : { body: "", resources: next }, { merge: true });
    setExists(true);
    setResources(next);
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (fileInput.current) fileInput.current.value = "";
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const contentType = RESOURCE_TYPES[ext];
    if (!contentType) return toast.error("Format non accepté : PDF, ZIP, Excel, Word ou PowerPoint uniquement.");
    if (file.size > MAX_RESOURCE_BYTES) return toast.error(`Fichier trop volumineux (${formatBytes(file.size)}) : 100 Mo maximum.`);

    const path = storagePaths.resource(courseId, safeFileName(file.name));
    const task = uploadBytesResumable(ref(storage(), path), file, { contentType });
    setUpload({ name: file.name, progress: 0, task });
    task.on(
      "state_changed",
      (s) => setUpload((u) => (u ? { ...u, progress: (s.bytesTransferred / s.totalBytes) * 100 } : u)),
      (err) => {
        setUpload(null);
        if ((err as { code?: string }).code !== "storage/canceled") toast.error(err);
      },
      async () => {
        setUpload(null);
        try {
          await persistResources([...resourcesRef.current, { name: file.name, path }]);
          toast.success("Ressource ajoutée.");
        } catch (err) {
          toast.error(err);
        }
      },
    );
  };

  const removeResource = async (r: LessonContent["resources"][number]) => {
    if (!(await confirm({ title: `Supprimer « ${r.name} » ?`, message: "Le fichier sera définitivement supprimé du stockage.", confirmLabel: "Supprimer" }))) return;
    await run(async () => {
      try {
        await deleteObject(ref(storage(), r.path));
      } catch (err) {
        if ((err as { code?: string }).code !== "storage/object-not-found") throw err;
      }
      await persistResources(resources.filter((x) => x.path !== r.path));
    }, "Ressource supprimée.", `rm-${r.path}`);
  };

  if (loading) return <Spinner />;
  if (loadError) return <Alert tone="error">{loadError}</Alert>;

  return (
    <div className="space-y-6">
      <Section
        title={`Contenu — ${lessonTitle}`}
        description="Texte de la leçon en Markdown (titres ##, listes, tableaux, liens). Le HTML brut est ignoré."
        actions={
          <>
            {dirty && <span className="self-center text-xs font-medium text-amber-700">Modifications non enregistrées</span>}
            <Button size="sm" onClick={saveBody} loading={isPending("save")} disabled={!dirty}>
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="mb-3 flex gap-1 lg:hidden" role="tablist" aria-label="Mode d'affichage">
          {(["edit", "preview"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cx("rounded-md px-3 py-1.5 text-sm font-medium", view === v ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-100")}
            >
              {v === "edit" ? "Éditer" : "Aperçu"}
            </button>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={cx(view === "preview" && "hidden lg:block")}>
            <label htmlFor="lesson-body" className="sr-only">
              Contenu Markdown
            </label>
            <Textarea
              id="lesson-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={22}
              maxLength={100_000}
              className="font-mono text-sm leading-relaxed"
              placeholder={"## Objectifs\n\n- Comprendre…\n- Savoir…"}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "s") {
                  e.preventDefault();
                  if (dirty) void saveBody();
                }
              }}
            />
            <p className="mt-1 text-xs text-ink-500">{body.length.toLocaleString("fr-FR")} caractères · Ctrl+S pour enregistrer</p>
          </div>
          <div className={cx("max-h-[34rem] overflow-y-auto rounded-lg bg-ink-50 p-4 ring-1 ring-inset ring-ink-100", view === "edit" && "hidden lg:block")}>
            {body.trim() ? <Markdown>{body}</Markdown> : <p className="text-sm text-ink-400">L'aperçu s'affichera ici.</p>}
          </div>
        </div>
      </Section>

      <Section
        title="Ressources téléchargeables"
        description="PDF, ZIP, Excel, Word, PowerPoint — 100 Mo max. Accessibles uniquement aux ayants droit."
        actions={
          <>
            <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()} disabled={!!upload}>
              <Upload className="size-4" aria-hidden /> Ajouter un fichier
            </Button>
          </>
        }
      >
        {upload && (
          <div className="mb-4 space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="truncate">{upload.name}</span>
              <span className="flex items-center gap-3">
                <span className="tabular-nums text-ink-500">{Math.round(upload.progress)} %</span>
                <button type="button" className="text-xs font-medium text-red-600 hover:underline" onClick={() => upload.task.cancel()}>
                  Annuler
                </button>
              </span>
            </div>
            <Progress value={upload.progress} />
          </div>
        )}
        {resources.length === 0 ? (
          <p className="text-sm text-ink-500">Aucune ressource.</p>
        ) : (
          <ul className="divide-y divide-ink-50">
            {resources.map((r) => (
              <li key={r.path} className="flex items-center justify-between gap-3 py-2">
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <Paperclip className="size-4 shrink-0 text-ink-400" aria-hidden />
                  <span className="truncate font-medium">{r.name}</span>
                </span>
                <IconButton label={`Supprimer ${r.name}`} tone="danger" onClick={() => removeResource(r)} disabled={isPending(`rm-${r.path}`)}>
                  <Trash2 className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
