"use client";

import { useState } from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";

export type SelectOption = {
  value: string | null;
  label: string;
  disabled?: boolean;
};

type SelectFieldProps = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  items: SelectOption[];
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  "aria-label": string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
};

export function SelectField({
  value,
  defaultValue = "",
  onValueChange,
  items,
  placeholder = "Select an option",
  className,
  triggerClassName,
  "aria-label": ariaLabel,
  disabled,
  required,
  name,
  id,
}: SelectFieldProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selectedValue = value ?? internalValue;

  return (
    <SelectPrimitive.Root
      name={name}
      items={items}
      value={selectedValue || null}
      required={required}
      onValueChange={(nextValue) => {
        const next = typeof nextValue === "string" ? nextValue : "";
        setInternalValue(next);
        onValueChange?.(next);
      }}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        id={id}
        disabled={disabled}
        className={cn(
          "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
          triggerClassName,
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          sideOffset={4}
          alignItemWithTrigger={false}
          className="z-50"
        >
          <SelectPrimitive.Popup className="max-h-[min(var(--available-height),20rem)] min-w-[var(--anchor-width)] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            <SelectPrimitive.List className="max-h-[min(var(--available-height),20rem)] overflow-y-auto">
              {items.map((item) => (
                <SelectPrimitive.Item
                  key={item.value ?? "__empty"}
                  value={item.value}
                  disabled={item.disabled}
                  className="relative flex min-h-8 cursor-default items-center rounded-sm py-1 pr-8 pl-2 text-sm outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <SelectPrimitive.ItemText>
                    {item.label}
                  </SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute right-2 flex size-4 items-center justify-center">
                    <Check className="size-4" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
