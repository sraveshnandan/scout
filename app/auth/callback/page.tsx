"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { completeSocialSignIn } from "@/app/actions/auth";
import { Logo } from "@/components/app/brand";
import { Spinner } from "@/components/ui/spinner";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    // CloudHike returns the token in the URL fragment, which never reaches a server log.
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("token");
    const err = params.get("error");
    history.replaceState(null, "", window.location.pathname);

    if (err || !token) {
      queueMicrotask(() => setError(err ? `Google sign-in was not completed (${err}).` : "No sign-in token was returned."));
      return;
    }
    completeSocialSignIn(token).then((result) => {
      if (result?.error) setError(result.error);
      else router.replace("/dashboard");
    });
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        <Logo />
        {error ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Link href="/sign-in" className="text-sm underline underline-offset-4">
              Back to sign in
            </Link>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Signing you in…
          </p>
        )}
      </div>
    </div>
  );
}
