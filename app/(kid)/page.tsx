import { redirect } from "next/navigation";
import { readKidChildId } from "@/lib/kid/session";
import { Lamb } from "@/components/kid/Lamb";
import { EnterForm } from "./EnterForm";

export default async function Home() {
  if (await readKidChildId()) redirect("/verses");
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-6 flex flex-col items-center text-center">
        <Lamb mood="hello" size={132} />
        <p className="mt-1 font-display text-lg text-stone-500">원내중앙교회 주일학교</p>
        <h1 className="font-display text-4xl text-honey-700">말씀 암송</h1>
        <p className="mt-2 text-stone-600">하나님 말씀을 마음에 새기고 달란트를 모아요</p>
      </div>
      <div className="rounded-[2rem] bg-white/90 p-6 shadow-sm">
        <EnterForm />
      </div>
    </main>
  );
}
