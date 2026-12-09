"use client";

import { useRef, useState } from "react";
import { CloudDownload, FileUp, HardDriveDownload, Loader2 } from "lucide-react";
import { resumenConteo, tiendaLocal } from "@/lib/local";
import { cerrarSesion } from "@/lib/sesion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { Campo, ErrorEnvio } from "@/components/admin/comun";

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Después de reemplazar los datos se reinicia la app (sesión y cachés nuevas). */
function reiniciar() {
  cerrarSesion();
  window.location.replace("/");
}

/**
 * Trae TODOS los datos del sistema en línea (Supabase) y reemplaza los del
 * celular. Solo lee de Supabase: el sistema en línea no cambia.
 */
export function TraerDeSupabase({ onListo }: { onListo?: () => void }) {
  const [url, setUrl] = useState("");
  const [clave, setClave] = useState("");
  const [progreso, setProgreso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setProgreso("Conectando…");
        try {
          const l = await tiendaLocal();
          const conteo = await l.respaldo.traerDeSupabase(url, clave, setProgreso);
          toast.exito(`Datos importados: ${resumenConteo(conteo)}.`);
          onListo?.();
          reiniciar();
        } catch (err) {
          setError(mensaje(err));
          setProgreso(null);
        }
      }}
    >
      <p className="text-muted-foreground text-sm">
        En <b>supabase.com</b> abre tu proyecto → <b>Project Settings</b> → <b>API Keys</b> (o <b>Data API</b>). Copia la
        URL del proyecto y la clave <b>secret</b> (o <b>service_role</b>). Solo se leen los datos: el sistema en línea no
        cambia. Necesita internet solo esta vez.
      </p>
      <Campo label="URL del proyecto" htmlFor="sb-url">
        <Input
          id="sb-url"
          required
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="https://xxxxxxxx.supabase.co"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </Campo>
      <Campo label="Clave secret / service_role" htmlFor="sb-clave">
        <Input
          id="sb-clave"
          required
          type="password"
          autoCapitalize="off"
          autoCorrect="off"
          className="font-mono"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
      </Campo>
      <ErrorEnvio>{error}</ErrorEnvio>
      <Button type="submit" size="lg" disabled={!url || !clave || !!progreso}>
        {progreso ? (
          <>
            <Loader2 className="animate-spin" /> {progreso}
          </>
        ) : (
          <>
            <CloudDownload /> Traer mis datos
          </>
        )}
      </Button>
    </form>
  );
}

/** Restaura un archivo de respaldo (.json) exportado desde la app. */
export function RestaurarRespaldo({ onListo, variante = "outline" }: { onListo?: () => void; variante?: "outline" | "default" }) {
  const input = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  return (
    <>
      <Button type="button" variant={variante} size="lg" disabled={ocupado} onClick={() => input.current?.click()}>
        {ocupado ? <Loader2 className="animate-spin" /> : <FileUp />} {ocupado ? "Restaurando…" : "Restaurar un respaldo"}
      </Button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setOcupado(true);
          try {
            const datos = JSON.parse(await f.text()) as unknown;
            await (await tiendaLocal()).respaldo.importar(datos);
            toast.exito("Respaldo restaurado.");
            onListo?.();
            reiniciar();
          } catch (err) {
            toast.error(err instanceof SyntaxError ? "El archivo no es un respaldo válido." : mensaje(err));
            setOcupado(false);
          }
        }}
      />
    </>
  );
}

/** Tarjeta de Configuración (solo en la app de celular). */
export function DatosCelular() {
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState<"supabase" | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos del celular</CardTitle>
        <CardDescription>
          Todo se guarda solo en este celular. Haz un respaldo seguido y guárdalo en Drive o envíatelo: si desinstalas la app
          o cambias de celular, con ese archivo recuperas todo.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Button
          size="lg"
          disabled={guardando}
          onClick={async () => {
            setGuardando(true);
            try {
              const c = await (await tiendaLocal()).respaldo.guardar();
              toast.exito(`Respaldo listo: ${resumenConteo(c)}.`);
            } catch (e) {
              toast.error(mensaje(e));
            } finally {
              setGuardando(false);
            }
          }}
        >
          {guardando ? <Loader2 className="animate-spin" /> : <HardDriveDownload />} Hacer un respaldo
        </Button>
        <p className="text-muted-foreground text-xs">
          Restaurar o traer datos <b>reemplaza todo</b> lo que hay en el celular.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <RestaurarRespaldo />
          <Button variant="outline" size="lg" onClick={() => setConfirmar("supabase")}>
            <CloudDownload /> Traer del sistema en línea
          </Button>
        </div>
      </CardContent>
      <Modal
        open={confirmar === "supabase"}
        onOpenChange={(o) => !o && setConfirmar(null)}
        titulo="Traer datos del sistema en línea"
        descripcion="Reemplaza todos los datos del celular por los del sistema en línea."
      >
        <TraerDeSupabase />
      </Modal>
    </Card>
  );
}
