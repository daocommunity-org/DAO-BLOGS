import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const shellClassName =
  "w-full max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 bg-background dashed-border-x";

export function PageShell({
  as: Component = "div",
  className,
  children,
}: {
  as?: ElementType;
  className?: string;
  children: ReactNode;
}) {
  return <Component className={cn(shellClassName, className)}>{children}</Component>;
}
