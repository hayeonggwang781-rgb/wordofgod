import { KidShell } from "@/components/kid/ui";
import { TestRunner } from "./TestRunner";

export const metadata = { title: "테스트하기 · 말씀 암송" };

export default async function TestPage(props: PageProps<"/verses/[id]/test">) {
  const { id } = await props.params;
  return (
    <KidShell back={{ href: "/verses", label: "말씀 고르기" }}>
      <TestRunner verseId={id} />
    </KidShell>
  );
}
