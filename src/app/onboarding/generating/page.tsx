import { requireUser } from "@/lib/auth";
import { getAiAllowance } from "@/lib/plan/allowance";
import { Generator } from "./generator";

export const metadata = { title: "Building your plan" };

export default async function GeneratingPage({ searchParams }: { searchParams: Promise<{ regenerate?: string }> }) {
  const user = await requireUser();
  const [{ regenerate }, ai] = await Promise.all([searchParams, getAiAllowance(user)]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <Generator regenerate={regenerate === "1"} withAi={ai.remaining > 0} />
    </main>
  );
}
