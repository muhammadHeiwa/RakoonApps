import * as React from "react";
import { cn } from "@/lib/utils";
import { controlClass } from "./input";

/** Select bawaan browser: sederhana, aksesibel, dan mudah diganti. */
function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return <select data-slot="select" className={cn(controlClass, "h-9 py-1", className)} {...props} />;
}

export { NativeSelect };
