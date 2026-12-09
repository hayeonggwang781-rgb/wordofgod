import { redirect } from "next/navigation";
import { readKidChildId } from "@/lib/kid/session";
import { EnterForm } from "./(kid)/EnterForm";

export default async function Home() {
  if (await readKidChildId()) redirect("/verses");
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="mb-2 text-center text-3xl font-extrabold text-amber-700">말씀 암송</h1>
      <p className="mb-8 text-center text-stone-600">하나님 말씀을 외우고 달란트를 모아요!</p>
      <EnterForm />
    </main>
  );
}
