"use client";

import { useEffect, useState } from "react";
import { Loader2, Store } from "lucide-react";
import { tiendaLocal } from "@/lib/local";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RestaurarRespaldo, TraerDeSupabase } from "./datos-celular";

const EMPEZAR_VACIA = "tienda-empezar-vacia";

type Estado = "cargando" | "vacia" | "lista" | { error: string };

/**
 * App de celular: espera a que la base local esté lista. La primera vez
 * (base vacía) ofrece traer los datos del sistema en línea, restaurar un
 * respaldo o empezar sin datos.
 */
export function ArranqueLocal({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<Estado>("cargando");

  useEffect(() => {
    let vivo = true;
    tiendaLocal()
      .then(async (l) => {
        let vacia = await l.respaldo.estaVacia();
        try {
          if (localStorage.getItem(EMPEZAR_VACIA)) vacia = false;
        } catch {}
        if (vivo) setEstado(vacia ? "vacia" : "lista");
      })
      .catch((e: unknown) => vivo && setEstado({ error: e instanceof Error ? e.message : String(e) }));
    return () => {
      vivo = false;
    };
  }, []);

  if (estado === "lista") return children;
  if (estado === "vacia") return <Bienvenida onEmpezar={() => setEstado("lista")} />;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      {typeof estado === "object" ? (
        <>
          <p className="font-medium">No se pudo abrir la base de datos del celular.</p>
          <p className="text-muted-foreground text-sm">{estado.error}</p>
          <Button onClick={() => window.location.reload()}>Reintentar</Button>
        </>
      ) : (
        <>
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          <p className="text-muted-foreground text-sm">Abriendo la tienda…</p>
        </>
      )}
    </div>
  );
}

function Bienvenida({ onEmpezar }: { onEmpezar: () => void }) {
  const [traer, setTraer] = useState(false);
  return (
    <div className="bg-muted/40 flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="bg-primary text-primary-foreground flex size-12 items-center justify-center rounded-xl">
              <Store className="size-6" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Bienvenido a Mi Tiendita</h1>
              <p className="text-muted-foreground text-sm">
                Todo funciona sin internet y se guarda en este celular. ¿Con qué datos empiezas?
              </p>
            </div>
          </div>
          {traer ? (
            <>
              <TraerDeSupabase />
              <Button variant="ghost" onClick={() => setTraer(false)}>
                Volver
              </Button>
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <Button size="lg" onClick={() => setTraer(true)}>
                Traer mis datos del sistema en línea
              </Button>
              <RestaurarRespaldo />
              <Button
                variant="ghost"
                onClick={() => {
                  try {
                    localStorage.setItem(EMPEZAR_VACIA, "1");
                  } catch {}
                  onEmpezar();
                }}
              >
                Empezar sin datos
              </Button>
              <p className="text-muted-foreground text-center text-xs">Contraseña inicial: adm1234 (cámbiala en Configuración).</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
