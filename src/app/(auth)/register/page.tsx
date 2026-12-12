"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/site/auth-shell";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { PasswordStrength } from "@/components/ui/password-strength";
import { register } from "../actions";

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pw, setPw] = useState("");

  async function onSubmit(formData: FormData) {
    setLoading(true);
    setError(null);
    const res = await register(formData);
    if (res?.error) {
      setError(res.error);
      setLoading(false);
    }
  }

  return (
    <AuthShell>
        <Card className="w-full max-w-md animate-scale-in shadow-xl shadow-foreground/5">
          <CardContent className="p-7 sm:p-8">
            <h1 className="font-display text-3xl font-bold">Create your account</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Track every report you file and get status notifications.
            </p>

            <form action={onSubmit} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="fullName">Full name</Label>
                <Input id="fullName" name="fullName" autoComplete="name" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone (optional)</Label>
                <Input id="phone" name="phone" type="tel" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required value={pw} onChange={(e) => setPw(e.target.value)} />
                {pw ? <PasswordStrength value={pw} /> : <p className="text-xs text-muted-foreground">Use 8 or more characters.</p>}
              </div>
              {error && (
                <p key={error} role="alert" className="anim-shake rounded-xl bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive">{error}</p>
              )}
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                {loading ? "Creating account…" : "Create Account"}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">Sign in</Link>
            </p>
          </CardContent>
        </Card>
    </AuthShell>
  );
}

