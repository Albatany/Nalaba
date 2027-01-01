import { cn } from "cn";
import type { ComponentProps } from "react";

function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-kendali border border-garis-isian bg-surface px-3.5 text-base text-ink placeholder:font-normal placeholder:text-muted hover:border-ink disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-bawah aria-invalid:bg-bawah-latar",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
