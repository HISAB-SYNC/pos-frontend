import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { AndalusLogo } from "@/components/shared/andalus-mark";
import { Button } from "@/components/ui/button";

import { UnsyncedSales } from "./unsynced-sales";

const NEW_HOST = "pos.andalustech.et";

export const metadata: Metadata = {
  title: "We've moved",
  robots: { index: false, follow: false },
};

export default function MovedPage() {
  // Only the retired Vercel copy has this page.
  if (process.env.VERCEL !== "1") notFound();

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-lg flex-col justify-center px-6 py-12">
      <AndalusLogo variant="compact" />

      <h1 className="mt-10 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Congratulations, Andalus has a new home
      </h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        This old address is no longer used. Sign in at the new one with the same email and password.
      </p>

      <div className="mt-8 border-y border-border py-5">
        <p className="text-sm text-muted-foreground">New address</p>
        <p className="mt-1 text-2xl font-semibold tracking-tight break-all sm:text-3xl">{NEW_HOST}</p>
      </div>

      <Button asChild size="lg" className="mt-8 h-12 w-full text-base">
        <a href={`https://${NEW_HOST}`}>
          Go to the new Andalus
          <ArrowRight aria-hidden />
        </a>
      </Button>

      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Bookmark the new address and replace any old shortcut on your phone or computer.
      </p>

      <UnsyncedSales newHost={NEW_HOST} />
    </main>
  );
}
