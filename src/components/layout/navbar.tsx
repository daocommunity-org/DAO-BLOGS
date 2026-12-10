import Link from "next/link";
import Image from "next/image";
import { AuthButton } from "@/features/auth/auth-button";
import { cn } from "@/lib/utils";

const headerContainerClassName =
  "w-full max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12";

interface NavbarProps {
  maxWidth?: string;
}

export function Navbar({ maxWidth }: NavbarProps = {}) {
  return (
    <header className="w-full bg-background border-b border-border/50">
      <div className={cn(headerContainerClassName, maxWidth, "h-16 sm:h-20 flex items-center justify-between gap-4")}>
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

