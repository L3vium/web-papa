import { doc, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { Camera } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { LIMITS } from "@shared/constants";
import { paths, storagePaths, type PublicProfile } from "@shared/models";
import { Alert, Button, Card, Field, Input, Spinner, Textarea } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { db, storage } from "~/lib/firebase";
import { useDocument } from "~/lib/firestore-hooks";
import { AccountSection } from "./Section";

const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function ProfileSection() {
  const { user, refresh } = useAuth();
  const uid = user!.uid;
  const profile = useDocument<PublicProfile>(paths.profile(uid));
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current || profile.loading) return;
    initialized.current = true;
    setDisplayName(profile.data?.displayName ?? user?.displayName ?? "");
    setBio(profile.data?.bio ?? "");
  }, [profile.loading, profile.data, user]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const name = displayName.trim();
    if (name.length < LIMITS.displayName.min || name.length > LIMITS.displayName.max) {
      setMsg({ tone: "error", text: `Le nom affiché doit contenir entre ${LIMITS.displayName.min} et ${LIMITS.displayName.max} caractères.` });
      return;
    }
    setBusy(true);
    try {
      await callFn("updateProfile", { displayName: name, bio: bio.trim() });
      await refresh().catch(() => {});
      setMsg({ tone: "success", text: "Profil mis à jour." });
    } catch (err) {
      setMsg({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarMsg(null);
    if (!AVATAR_TYPES.includes(file.type)) {
      setAvatarMsg({ tone: "error", text: "Format non pris en charge : utilisez une image PNG, JPEG ou WebP." });
      return;
    }
    if (file.size >= LIMITS.avatarMaxBytes) {
      setAvatarMsg({ tone: "error", text: "Image trop lourde : 2 Mo maximum." });
      return;
    }
    if (!profile.data) {
      setAvatarMsg({ tone: "error", text: "Votre profil est en cours de création. Réessayez dans un instant." });
      return;
    }
    setAvatarBusy(true);
    try {
      const r = ref(storage(), storagePaths.avatar(uid));
      await uploadBytes(r, file, { contentType: file.type, cacheControl: "public, max-age=3600" });
      const url = await getDownloadURL(r);
      // Le jeton de téléchargement survit au remplacement du fichier : paramètre de version anti-cache.
      const versioned = `${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}`;
      await updateDoc(doc(db(), paths.profile(uid)), { avatarUrl: versioned });
      setAvatarMsg({ tone: "success", text: "Photo de profil mise à jour." });
    } catch (err) {
      setAvatarMsg({ tone: "error", text: errorMessage(err) });
    } finally {
      setAvatarBusy(false);
    }
  }

  const initial = (displayName || user?.email || "?").charAt(0).toUpperCase();

  return (
    <AccountSection id="profil" title="Profil" description="Ces informations sont visibles par les autres membres sur le forum.">
      <Card>
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <div className="relative size-20 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-brand-400 to-brand-700 ring-4 ring-ink-50">
            {profile.data?.avatarUrl ? (
              <img src={profile.data.avatarUrl} alt="Votre photo de profil" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center font-display text-3xl font-semibold text-white" aria-hidden>
                {initial}
              </span>
            )}
            {avatarBusy && (
              <span className="absolute inset-0 flex items-center justify-center bg-ink-950/50">
                <Spinner className="size-6 text-white" />
              </span>
            )}
          </div>
          <div>
            <input ref={fileRef} type="file" accept={AVATAR_TYPES.join(",")} className="sr-only" onChange={onFile} tabIndex={-1} aria-hidden />
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} loading={avatarBusy}>
              <Camera className="size-4" aria-hidden />
              Changer la photo
            </Button>
            <p className="mt-2 text-xs text-ink-500">PNG, JPEG ou WebP · 2 Mo maximum.</p>
          </div>
        </div>
        {avatarMsg && (
          <Alert tone={avatarMsg.tone} className="mt-4">
            {avatarMsg.text}
          </Alert>
        )}
      </Card>

      <Card>
        <form onSubmit={save} className="space-y-5" noValidate>
          <Field label="Adresse email" htmlFor="acc-email" hint="Utilisée pour la connexion et les emails importants. Non visible publiquement.">
            <Input id="acc-email" value={user?.email ?? ""} disabled readOnly />
          </Field>
          <Field label="Nom affiché" htmlFor="acc-name">
            <Input id="acc-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={LIMITS.displayName.max} autoComplete="nickname" />
          </Field>
          <Field label="Bio" htmlFor="acc-bio" hint={`${bio.length}/${LIMITS.bio} caractères`}>
            <Textarea
              id="acc-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, LIMITS.bio))}
              maxLength={LIMITS.bio}
              placeholder="Ex. : étudiant en master finance, je prépare des entretiens en audit."
            />
          </Field>
          <div aria-live="polite">{msg && <Alert tone={msg.tone}>{msg.text}</Alert>}</div>
          <Button type="submit" loading={busy} disabled={profile.loading}>
            Enregistrer
          </Button>
        </form>
      </Card>
    </AccountSection>
  );
}
