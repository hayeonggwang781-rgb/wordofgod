import Link from "next/link";
import { z } from "zod";
import { KidShell, ErrorBox } from "@/components/kid/ui";
import { ReferenceGuess } from "@/components/kid/ReferenceGuess";

export const metadata = { title: "장·절 맞히기 · 말씀 암송" };

export default async function GuessPage(props: PageProps<"/verses/[id]/guess">) {
  const sp = await props.searchParams;
  const passId = typeof sp.pass === "string" && z.uuid().safeParse(sp.pass).success ? sp.pass : null;
  return (
    <KidShell back={{ href: "/verses", label: "말씀 고르기" }}>
      <h1 className="mb-4 font-display text-3xl">장·절 맞히기</h1>
      {passId ? <ReferenceGuess passId={passId} /> : <ErrorBox message="잘못된 주소예요." />}
      <Link href="/verses" className="mt-6 block text-center font-display text-lg text-honey-700">말씀 고르기로 돌아가기</Link>
    </KidShell>
  );
}
