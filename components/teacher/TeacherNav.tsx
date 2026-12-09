"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/teacher", label: "처음" },
  { href: "/teacher/children", label: "아이" },
  { href: "/teacher/classes", label: "반" },
  { href: "/teacher/verses", label: "말씀" },
  { href: "/teacher/passes", label: "통과" },
  { href: "/teacher/recordings", label: "녹음" },
  { href: "/teacher/talents", label: "달란트" },
  { href: "/teacher/settings", label: "설정" },
];

export function TeacherNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {LINKS.map((l) => {
        const active = l.href === "/teacher" ? pathname === "/teacher" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
              active ? "bg-amber-600 text-white" : "text-stone-700 hover:bg-amber-100"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
