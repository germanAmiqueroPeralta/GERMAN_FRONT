import { redirect } from "next/navigation";
import { LoginHero } from "@/components/login/login-hero";
import { RegisterForm } from "@/components/login/register-form";

/**
 * Registro público de padres. Con PUBLIC_REGISTRATION=true (aquí y en el backend) la madre, el
 * padre o el apoderado crea su cuenta con su DNI y el DNI/CNV + fecha de nacimiento de un hijo:
 * si HIS-MINSA lo registra como responsable de ese niño, el vínculo se aprueba solo; si no,
 * queda pendiente para el establecimiento. Apagado, redirige al login.
 */
export default function Page() {
  if (process.env.PUBLIC_REGISTRATION !== "true") redirect("/login");

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-3xl border border-border bg-card shadow-xl lg:min-h-[36rem] lg:grid-cols-[1.05fr_0.95fr]">
          <LoginHero />
          <RegisterForm />
        </div>
      </div>
    </main>
  );
}
