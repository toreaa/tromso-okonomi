"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const nav = [
  { href: "/", label: "Oversikt" },
  { href: "/driftsregnskap", label: "Driftsregnskap" },
  { href: "/gjeld", label: "Gjeld" },
  { href: "/investeringer", label: "Investeringer" },
];

export default function Navigation() {
  const pathname = usePathname();

  return (
    <nav className="border-b border-border bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold text-foreground">
              Tromsø Kommune
            </span>
            <span className="text-sm text-muted-foreground">Økonomi</span>
          </div>
          <div className="flex gap-6">
            {nav.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={
                  pathname === href
                    ? "text-sm font-medium text-primary border-b-2 border-primary pb-1"
                    : "text-sm font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
}
