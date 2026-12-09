"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { Camera, CameraOff, Flashlight, FlashlightOff, Loader2, ScanBarcode, X } from "lucide-react";
import { crearLector } from "@/lib/lector-codigos";
import { useLectorUsb } from "@/hooks/use-lector-usb";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** true si el dispositivo tiene al menos una cámara (null mientras se averigua). */
export function useHayCamara() {
  const [hay, setHay] = useState<boolean | null>(null);
  useEffect(() => {
    // mediaDevices no existe fuera de un contexto seguro (http que no sea localhost).
    const md = navigator.mediaDevices as MediaDevices | undefined;
    const dispositivos = md ? md.enumerateDevices() : Promise.resolve([]);
    dispositivos
      .then((ds) => setHay(ds.some((d) => d.kind === "videoinput")))
      .catch(() => setHay(false));
  }, []);
  return hay;
}

/**
 * Campo "Código manual" + botón de cámara para escanear el código de barras.
 * `onCodigo` devuelve un mensaje de error, o null si el código se aceptó.
 */
export function CodigoInput({ onCodigo }: { onCodigo: (codigo: string) => string | null }) {
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const enviar = (valor: string) => {
    if (!valor.trim()) return;
    const err = onCodigo(valor.trim());
    setError(err);
    if (!err) setCodigo("");
    else setCodigo(valor.trim());
  };
  // Lector USB/Bluetooth: funciona aunque este campo no esté seleccionado.
  useLectorUsb(enviar);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <ScanBarcode className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9 font-mono"
            placeholder="Código manual (Enter para agregar)"
            inputMode="numeric"
            value={codigo}
            aria-label="Código de barras"
            aria-invalid={!!error}
            onChange={(e) => {
              setCodigo(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                enviar(codigo);
              }
            }}
          />
        </div>
        <BotonCamara onDetectado={enviar} />
      </div>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}

/** Botón con el ícono de cámara que abre el escáner (desactivado si no hay cámara). */
export function BotonCamara({ onDetectado }: { onDetectado: (codigo: string) => void }) {
  const [escaneando, setEscaneando] = useState(false);
  const hayCamara = useHayCamara();
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={hayCamara === false}
        title={hayCamara === false ? "No se detectó una cámara" : "Escanear con la cámara"}
        aria-label="Escanear con la cámara"
        onClick={() => setEscaneando(true)}
      >
        {hayCamara === false ? <CameraOff /> : <Camera />}
      </Button>
      <EscanerDialog
        open={escaneando}
        onOpenChange={setEscaneando}
        onDetectado={(valor) => {
          setEscaneando(false);
          onDetectado(valor);
        }}
      />
    </>
  );
}

function EscanerDialog({
  open,
  onOpenChange,
  onDetectado,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDetectado: (codigo: string) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content className="bg-background data-[state=open]:animate-in data-[state=open]:zoom-in-95 fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-xl border p-6 shadow-lg">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-semibold">Escanear código de barras</Dialog.Title>
              <Dialog.Description className="text-muted-foreground text-sm">
                Pon el código dentro del recuadro, a unos 15–20 cm. Si se ve borroso, aléjalo un poco.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Cerrar">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {open && <VistaCamara onDetectado={onDetectado} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Lo que algunas cámaras permiten ajustar (no viene completo en los tipos de TS). */
type Capacidades = MediaTrackCapabilities & {
  focusMode?: string[];
  zoom?: { min: number; max: number; step?: number };
  torch?: boolean;
};
const capacidades = (t: MediaStreamTrack): Capacidades =>
  (t.getCapabilities?.() as Capacidades | undefined) ?? ({} as Capacidades);
const tieneAutofoco = (t: MediaStreamTrack) => !!capacidades(t).focusMode?.includes("continuous");

const VIDEO: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 } };

/**
 * Abre la cámara trasera en alta resolución. En celulares con varias cámaras
 * el navegador a veces elige la gran angular, que no enfoca de cerca (de ahí
 * la imagen borrosa): si la elegida no tiene autofoco, prueba las otras
 * traseras y se queda con la primera que sí lo tenga.
 */
async function abrirCamara(): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { ...VIDEO, facingMode: { ideal: "environment" } },
    audio: false,
  });
  const [track] = stream.getVideoTracks();
  if (!track || tieneAutofoco(track) || !track.getCapabilities) return stream;

  const actual = track.getSettings().deviceId;
  const traseras = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "videoinput" && d.deviceId !== actual && /back|rear|trasera|environment/i.test(d.label),
  );
  for (const d of traseras) {
    try {
      const otro = await navigator.mediaDevices.getUserMedia({
        video: { ...VIDEO, deviceId: { exact: d.deviceId } },
        audio: false,
      });
      const [t] = otro.getVideoTracks();
      if (t && tieneAutofoco(t)) {
        stream.getTracks().forEach((x) => x.stop());
        return otro;
      }
      otro.getTracks().forEach((x) => x.stop());
    } catch {
      /* cámara ocupada o no disponible: sigue con la siguiente */
    }
  }
  return stream;
}

function VistaCamara({ onDetectado }: { onDetectado: (codigo: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargandoLector, setCargandoLector] = useState(true);
  const [zooms, setZooms] = useState<number[]>([]);
  const [zoom, setZoom] = useState<number | null>(null);
  const [hayLinterna, setHayLinterna] = useState(false);
  const [linterna, setLinterna] = useState(false);
  // El callback cambia en cada render del padre; no debe reiniciar la cámara.
  const onDetectadoRef = useRef(onDetectado);
  useEffect(() => {
    onDetectadoRef.current = onDetectado;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelado = false;

    (async () => {
      try {
        stream = await abrirCamara();
      } catch {
        setError("No se pudo acceder a la cámara. Revisa los permisos del navegador.");
        return;
      }
      if (cancelado) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const video = videoRef.current;
      const [track] = stream.getVideoTracks();
      if (!video || !track) return;
      trackRef.current = track;
      video.srcObject = stream;
      await video.play().catch(() => {});

      // Autofoco continuo y un poco de zoom: así el código se lee desde más
      // lejos, a la distancia en que la cámara sí logra enfocar.
      const caps = capacidades(track);
      const ajustes: Record<string, unknown> = {};
      if (caps.focusMode?.includes("continuous")) ajustes.focusMode = "continuous";
      if (caps.zoom && caps.zoom.max >= 1.5) {
        const opciones = [1, 1.5, 2, 3].filter((z) => z >= caps.zoom!.min && z <= caps.zoom!.max);
        const inicial = opciones.includes(2) ? 2 : opciones[opciones.length - 1];
        ajustes.zoom = inicial;
        setZooms(opciones);
        setZoom(inicial);
      }
      if (Object.keys(ajustes).length) {
        await track.applyConstraints({ advanced: [ajustes as MediaTrackConstraintSet] }).catch(() => {});
      }
      setHayLinterna(!!caps.torch);

      let lector;
      try {
        lector = await crearLector();
      } catch {
        if (!cancelado) setError("No se pudo cargar el lector de códigos. Revisa la conexión o escribe el código.");
        return;
      } finally {
        if (!cancelado) setCargandoLector(false);
      }

      const leer = async () => {
        if (cancelado) return;
        if (video.readyState >= 2) {
          try {
            const [hit] = await lector.detect(video);
            if (hit?.rawValue && !cancelado) {
              cancelado = true;
              navigator.vibrate?.(80);
              onDetectadoRef.current(hit.rawValue);
              return;
            }
          } catch {
            /* frame sin código */
          }
        }
        timer = setTimeout(leer, 120);
      };
      void leer();
    })();

    return () => {
      cancelado = true;
      clearTimeout(timer);
      trackRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const ajustar = (c: Record<string, unknown>) =>
    trackRef.current?.applyConstraints({ advanced: [c as MediaTrackConstraintSet] }).catch(() => {});

  if (error) return <p className="text-destructive text-sm">{error}</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-black sm:aspect-video">
        <video ref={videoRef} className="size-full object-cover" muted playsInline />
        {/* Recuadro guía: fuera de él se oscurece. */}
        <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[38%] -translate-y-1/2 rounded-md border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
          <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80" />
        </div>
        {cargandoLector && (
          <span className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-2 text-xs text-white">
            <Loader2 className="size-3.5 animate-spin" /> Preparando lector…
          </span>
        )}
      </div>
      {(zooms.length > 1 || hayLinterna) && (
        <div className="flex items-center justify-between gap-2">
          <div role="group" aria-label="Zoom" className="bg-muted flex rounded-md p-0.5">
            {zooms.map((z) => (
              <button
                key={z}
                type="button"
                aria-pressed={zoom === z}
                onClick={() => {
                  setZoom(z);
                  void ajustar({ zoom: z });
                }}
                className={cn(
                  "h-8 min-w-11 rounded-[5px] px-2 text-sm tabular-nums transition-colors",
                  zoom === z ? "bg-background text-foreground shadow-xs" : "text-muted-foreground",
                )}
              >
                {String(z).replace(".", ",")}×
              </button>
            ))}
          </div>
          {hayLinterna && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={linterna ? "Apagar linterna" : "Encender linterna"}
              aria-pressed={linterna}
              onClick={() => {
                setLinterna(!linterna);
                void ajustar({ torch: !linterna });
              }}
            >
              {linterna ? <FlashlightOff /> : <Flashlight />}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
