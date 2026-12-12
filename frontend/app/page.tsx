"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      router.replace(user ? "/hosted-zones" : "/login");
    }
  }, [user, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--aws-bg)] text-[var(--aws-text)]">
      <div className="flex items-center gap-3 text-sm text-[var(--aws-text-secondary)]">
        <span className="h-4 w-4 rounded-full border-2 border-[var(--aws-blue)] border-t-transparent animate-spin" />
        Redirecting to AWS Route 53 Console...
      </div>
    </div>
  );
}
