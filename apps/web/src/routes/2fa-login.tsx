import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { api, DEMO_MODE } from "@/lib/api";
import { useAuth, demoLogin } from "@/lib/auth";
import { Alert, Button, Card, Input } from "@/components/ui";

interface SearchParams { temp_token?: string }

export const Route = createFileRoute("/2fa-login")({
  validateSearch: (s: Record<string, unknown>): SearchParams => ({
    temp_token: typeof s.temp_token === "string" ? s.temp_token : undefined,
  }),
  head: () => ({ meta: [{ title: "Two-factor authentication — OP tools" }] }),
  component: TwoFAPage,
});

function TwoFAPage() {
  const { temp_token } = Route.useSearch();
  const navigate = useNavigate();
  const { refresh, setUser } = useAuth();
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [backup, setBackup] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!temp_token) { navigate({ to: "/" }); return; }
    inputRef.current?.focus();
  }, [temp_token, navigate]);

  useEffect(() => {
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) { clearInterval(t); navigate({ to: "/" }); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [navigate]);

  const submit = async (token: string) => {
    if (!temp_token) return;
    setSubmitting(true);
    setError(null);
    try {
      if (DEMO_MODE) {
        demoLogin(setUser);
        navigate({ to: "/dashboard" });
        return;
      }
      await api("/api/auth/2fa/verify-login", {
        method: "POST",
        body: JSON.stringify({ token, temp_token }),
      });
      await refresh();
      navigate({ to: "/dashboard" });
    } catch (err) {
      const e = err as { message?: string };
      setError(e.message ?? "Invalid code");
    } finally {
      setSubmitting(false);
    }
  };

  const onCodeChange = (v: string) => {
    const clean = v.replace(/\D/g, "").slice(0, 6);
    setCode(clean);
    if (clean.length === 6 && !submitting) void submit(clean);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center overflow-hidden bg-transparent px-4">
      <Card className="relative w-full max-w-md bg-card/80 backdrop-blur-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-3xl">🔐</div>
          <h1 className="text-xl font-bold">Two-factor authentication</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter the 6-digit code from Google Authenticator
          </p>
        </div>

        <div className="mb-4 flex items-center justify-center gap-2 text-sm">
          <span className="text-muted-foreground">Expires in:</span>
          <span className="mono font-bold text-primary">{mm}:{ss}</span>
        </div>

        {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

        {!useBackup ? (
          <>
            <Input
              ref={inputRef}
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => onCodeChange(e.target.value)}
              className="mono text-center text-3xl tracking-[0.5em]"
              placeholder="------"
            />
            <Button
              onClick={() => submit(code)}
              loading={submitting}
              disabled={code.length !== 6}
              className="mt-4 w-full"
            >
              Verify code
            </Button>
            <button
              type="button"
              onClick={() => { setUseBackup(true); setError(null); }}
              className="mt-4 block w-full text-center text-xs text-primary hover:underline"
            >
              Use a backup code
            </button>
          </>
        ) : (
          <>
            <Input
              dir="ltr"
              maxLength={8}
              value={backup}
              onChange={(e) => setBackup(e.target.value.toUpperCase().slice(0, 8))}
              className="mono text-center text-xl tracking-widest"
              placeholder="XXXXXXXX"
            />
            <Button
              onClick={() => submit(backup)}
              loading={submitting}
              disabled={backup.length < 6}
              className="mt-4 w-full"
            >
              Verify backup code
            </Button>
            <button
              type="button"
              onClick={() => { setUseBackup(false); setError(null); }}
              className="mt-4 block w-full text-center text-xs text-muted-foreground hover:text-foreground"
            >
              Back to authenticator code
            </button>
          </>
        )}

        <div className="mt-6 text-center">
          <Link to="/" className="text-xs text-muted-foreground hover:text-foreground">
            ← Back to login
          </Link>
        </div>
      </Card>
    </div>
  );
}
