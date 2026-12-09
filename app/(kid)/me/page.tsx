import { KidShell } from "@/components/kid/ui";
import { Me } from "./Me";

export const metadata = { title: "내 달란트 · 말씀 암송" };

export default function MePage() {
  return (
    <KidShell back={{ href: "/verses", label: "말씀 고르기" }}>
      <Me />
    </KidShell>
  );
}
