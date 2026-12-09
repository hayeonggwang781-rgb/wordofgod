import { KidShell } from "@/components/kid/ui";
import { Practice } from "./Practice";

export const metadata = { title: "연습하기 · 말씀 암송" };

export default async function PracticePage(props: PageProps<"/verses/[id]/practice">) {
  const { id } = await props.params;
  return (
    <KidShell back={{ href: "/verses", label: "말씀 고르기" }}>
      <Practice verseId={id} />
    </KidShell>
  );
}
