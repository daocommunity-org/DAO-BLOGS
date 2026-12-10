import Link from "next/link";
import Image from "next/image";
import { AuthButton } from "@/features/auth/auth-button";
import { shellClassName } from "@/components/layout/page-shell";
import { cn } from "@/lib/utils";

interface NavbarProps {
  maxWidth?: string;
}

export function Navbar({ maxWidth }: NavbarProps = {}) {
  return (
    <header className="w-full dashed-border-b">
      <div className={cn(shellClassName, maxWidth, "h-16 sm:h-20 flex items-center justify-between gap-4")}>
        <Link
          href="/"
          className="flex items-center gap-3 hover:opacity-90 transition-opacity min-w-0"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 relative shrink-0 flex items-center justify-center">
            <Image
              src="/dao-logo.png"
              alt="DAO Community Logo"
              width={36}
              height={36}
              className="w-full h-full object-contain"
              priority
            />
          </div>
          <span className="font-semibold text-foreground text-base sm:text-lg tracking-tight truncate">
            DAO Community
          </span>
        </Link>

        <div className="shrink-0">
          <AuthButton />
        </div>
      </div>
    </header>
  );
}

