export function BibleSourceNote({ label = "성경전서 개역한글판, 대한성서공회" }: { label?: string }) {
  return <p className="mt-6 text-center text-xs text-stone-500">{label}</p>;
}
