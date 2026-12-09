import { KidShell } from "@/components/kid/ui";
import { VerseList } from "./VerseList";

export const metadata = { title: "말씀 고르기 · 말씀 암송" };

export default function VersesPage() {
  return (
    <KidShell>
      <VerseList />
    </KidShell>
  );
}
