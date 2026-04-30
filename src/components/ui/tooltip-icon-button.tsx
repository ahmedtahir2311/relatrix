"use client";

import { forwardRef } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Props
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  icon: React.ReactNode;
  label: string;
  variant?: "ghost" | "secondary" | "destructive" | "default" | "outline";
  size?: "icon" | "sm";
  side?: "top" | "right" | "bottom" | "left";
}

/**
 * Icon-only button with a built-in tooltip and aria-label.
 * Use everywhere an icon stands alone for an action.
 */
export const TooltipIconButton = forwardRef<HTMLButtonElement, Props>(
  function TooltipIconButton(
    { icon, label, variant = "ghost", size = "icon", side = "bottom", className, ...rest },
    ref,
  ) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={ref}
            type="button"
            size={size}
            variant={variant}
            aria-label={label}
            className={cn(size === "icon" && "h-8 w-8", className)}
            {...rest}
          >
            {icon}
          </Button>
        </TooltipTrigger>
        <TooltipContent side={side}>{label}</TooltipContent>
      </Tooltip>
    );
  },
);
