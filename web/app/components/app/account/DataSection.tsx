import { Download, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { BRAND } from "@shared/brand";
import { Dialog } from "~/components/app/Dialog";
import { ReauthDialog } from "~/components/auth/ReauthDialog";
import { Alert, Button, Card, Field, Input } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { signOut } from "~/lib/auth";
import { AccountSection } from "./Section";

const CONFIRM_WORD = "SUPPRIMER";

export function DataSection() {
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [reauthOpen, setReauthOpen] = useState(false);

  async function exportData() {
    setExporting(true);
    setExportMsg(null);
    try {
      const { data } = await callFn("exportMyData", {});
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${BRAND.name.toLowerCase()}-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setExportMsg({ tone: "success", text: "Vos données ont été téléchargées." });
    } catch (err) {
      setExportMsg({ tone: "error", text: errorMessage(err) });
    } finally {
      setExporting(false);
    }
  }

  function continueDelete(e: FormEvent) {
    e.preventDefault();
    if (typed.trim() !== CONFIRM_WORD) return;
    setConfirmOpen(false);
    setReauthOpen(true);
  }

  async function deleteAccount() {
    await callFn("deleteMyAccount", { confirm: CONFIRM_WORD });
    try {
      await signOut();
    } catch {
      /* compte déjà supprimé côté serveur */
    }
    navigate("/", { replace: true });
  }

  return (
    <AccountSection id="donnees" title="Données personnelles" description="Conformément au RGPD, vous pouvez exporter ou supprimer vos données à tout moment.">
      <Card>
        <h3 className="font-semibold text-ink-900">Exporter mes données</h3>
        <p className="mt-1 text-sm text-ink-600">Téléchargez une copie de vos données (profil, progression, commandes, messages du forum) au format JSON.</p>
        <div className="mt-4 space-y-3" aria-live="polite">
          {exportMsg && <Alert tone={exportMsg.tone}>{exportMsg.text}</Alert>}
          <Button variant="secondary" onClick={exportData} loading={exporting}>
            <Download className="size-4" aria-hidden />
            Exporter mes données
          </Button>
        </div>
      </Card>

      <Card className="ring-red-100">
        <h3 className="font-semibold text-red-700">Supprimer mon compte</h3>
        <p className="mt-1 text-sm text-ink-600">
          Suppression définitive de votre compte, de votre progression et de vos accès. Vos messages sur le forum seront anonymisés. Pensez à résilier votre abonnement
          au préalable. Cette action est irréversible.
        </p>
        <Button
          variant="danger"
          className="mt-4"
          onClick={() => {
            setTyped("");
            setConfirmOpen(true);
          }}
        >
          <Trash2 className="size-4" aria-hidden />
          Supprimer mon compte
        </Button>
      </Card>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Supprimer définitivement votre compte ?"
        description="Toutes vos données seront effacées et vos achats ne seront plus accessibles. Cette action ne peut pas être annulée."
        size="sm"
      >
        <form onSubmit={continueDelete} className="space-y-4">
          <Field label={`Pour confirmer, saisissez « ${CONFIRM_WORD} »`} htmlFor="delete-confirm">
            <Input id="delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus />
          </Field>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" disabled={typed.trim() !== CONFIRM_WORD}>
              Continuer
            </Button>
          </div>
        </form>
      </Dialog>

      <ReauthDialog
        open={reauthOpen}
        onClose={() => setReauthOpen(false)}
        title="Dernière étape"
        description="Confirmez votre identité pour supprimer définitivement votre compte."
        confirmLabel="Supprimer définitivement"
        danger
        onConfirmed={deleteAccount}
      />
    </AccountSection>
  );
}
