"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

/**
 * Campo de fecha (yyyy-mm-dd) usado en todo el sistema:
 * - Abre el calendario al tocar cualquier parte del campo, no solo el ícono.
 * - Ancho mínimo para que la fecha completa (dd/mm/aaaa) se lea sin cortes.
 * - Botón × para borrarla cuando es opcional.
 * Los colores del calendario nativo siguen el modo claro/oscuro (color-scheme
 * en globals.css).
 */
export function CampoFecha({
  value,
  onChange,
  borrable = false,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> & {
  value: string;
  onChange: (valor: string) => void;
  /** Muestra la × para dejar la fecha vacía. */
  borrable?: boolean;
}) {
  const abrir = (e: React.MouseEvent<HTMLInputElement>) => {
    // showPicker no existe en navegadores viejos y falla si el campo está deshabilitado.
    try {
      e.currentTarget.showPicker?.();
    } catch {}
  };

  return (
    <div className={cn("relative h-9 min-w-[9.5rem]", className)}>
      <Input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={abrir}
        className={cn(
          "h-full w-full cursor-pointer tabular-nums",
          // Sin fecha, el texto "dd/mm/aaaa" va atenuado como un placeholder.
          !value && "text-muted-foreground",
          borrable && value && "pr-14",
        )}
        {...props}
      />
      {borrable && value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-8 -translate-y-1/2 rounded p-0.5"
          aria-label="Borrar fecha"
          title="Borrar fecha"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
