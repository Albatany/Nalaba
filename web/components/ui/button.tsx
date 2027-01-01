import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-kendali border border-transparent text-base font-bold whitespace-nowrap select-none transition-[background-color,border-color,transform] duration-150 ease-halus active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-hover",
        outline: "border-garis-isian bg-surface text-ink hover:bg-cream active:bg-cream",
        ghost: "text-ink hover:bg-cream active:bg-cream",
      },
      size: {
        default: "h-11 px-5",
        lg: "h-13 px-7 text-lg",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

function Button({ className, variant, size, asChild = false, type = "button", ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
