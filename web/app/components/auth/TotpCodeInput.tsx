import { forwardRef, type InputHTMLAttributes } from "react";
import { Input } from "~/components/ui";

/** Champ de code à 6 chiffres (TOTP) : clavier numérique, saisie automatique OTP, chiffres uniquement. */
export const TotpCodeInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & { value: string; onChange: (v: string) => void }>(
  function TotpCodeInput({ value, onChange, className, ...rest }, ref) {
    return (
      <Input
        ref={ref}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        placeholder="123456"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className={className ?? "text-center font-mono text-2xl tracking-[0.5em] sm:text-2xl"}
        {...rest}
      />
    );
  },
);
