import { createFileRoute, useRouter, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { DEMO_MODE } from "@/lib/api";
import { useAuth, demoLogin } from "@/lib/auth";
import { loginUser } from "@/modules/auth";
import { Alert, Button, Card, Input, Spinner } from "@/components/ui";
import { AppLogo } from "@/components/AppLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Login — OP tools dashboard" },
      { name: "description", content: "Sign in to the crypto operations dashboard" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const router = useRouter();
  const navigate = useNavigate();
  const { user, loading, refresh, setUser } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.navigate({ to: "/dashboard" });
  }, [user, loading, router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (username.trim().length < 3) {
      setError("Username must be at least 3 characters");
      return;
    }
    if (!password) {
      setError("Enter your password");
      return;
    }

    setSubmitting(true);
    try {
      if (DEMO_MODE) {
        demoLogin(setUser);
        navigate({ to: "/dashboard" });
        return;
      }
      await loginUser({
        data: { username: username.trim(), password },
      });
      await refresh();
      navigate({ to: "/dashboard" });
    } catch (err) {
      const e = err as { message?: string };
      setError(e.message ?? "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-primary" />
      </div>
    );
  }

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center overflow-hidden bg-transparent px-4">
      <div className="absolute left-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <Card className="relative w-full max-w-md bg-card/80 backdrop-blur-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <AppLogo size="lg" />
          </div>
          <h1 className="text-xl font-bold">OP tools dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to continue</p>
        </div>

        {DEMO_MODE && (
          <div className="mb-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-center text-xs text-primary">
            Demo mode is on — any username and password will work
          </div>
        )}

        {error && (
          <div className="mb-4">
            <Alert kind="error">{error}</Alert>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Username
            </label>
            <Input
              dir="ltr"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="username"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Password
            </label>
            <Input
              dir="ltr"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <Button type="submit" loading={submitting} className="w-full">
            Sign in
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">Operations dashboard</p>
      </Card>
    </div>
  );
}
