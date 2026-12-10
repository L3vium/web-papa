import { ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router";
import { BRAND } from "@shared/brand";
import { AuthCard } from "~/components/auth/AuthCard";
import { Button } from "~/components/ui";
import { signOut, useAuth } from "~/lib/auth";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Compte suspendu");

export default function Suspended() {
  const { user } = useAuth();
  const navigate = useNavigate();

  async function logout() {
    await signOut();
    navigate("/", { replace: true });
  }

  return (
    <AuthCard title="Accès suspendu">
      <div className="flex flex-col items-center text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <ShieldAlert className="size-7" aria-hidden />
        </span>
        <p className="mt-4 text-ink-700">L'accès à votre compte est actuellement suspendu.</p>
        <p className="mt-2 text-sm text-ink-500">
          Si vous pensez qu'il s'agit d'une erreur ou souhaitez plus d'informations, contactez notre équipe : nous vous répondrons rapidement.
        </p>
        {BRAND.supportEmail && (
          <a href={`mailto:${BRAND.supportEmail}`} className="mt-4 font-semibold text-brand-700 hover:underline">
            {BRAND.supportEmail}
          </a>
        )}
        {user && (
          <Button variant="secondary" className="mt-6" onClick={logout}>
            Se déconnecter
          </Button>
        )}
      </div>
    </AuthCard>
  );
}
