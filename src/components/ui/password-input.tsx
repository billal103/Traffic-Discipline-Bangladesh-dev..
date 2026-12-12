"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";

/** Password field with a show / hide toggle. */
export const PasswordInput = React.forwardRef<HTMLInputElement, Omit<InputProps, "type">>((props, ref) => {
  const [show, setShow] = React.useState(false);
  const [caps, setCaps] = React.useState(false);
  return (
    <div className="relative">
      <Input
        ref={ref}
        type={show ? "text" : "password"}
        className="pr-11"
        {...props}
        onKeyUp={(e) => { setCaps(e.getModifierState("CapsLock")); props.onKeyUp?.(e); }}
        onBlur={(e) => { setCaps(false); props.onBlur?.(e); }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      {caps && <p className="mt-1.5 animate-fade-in text-xs font-medium text-warning">Caps Lock is on</p>}
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";
