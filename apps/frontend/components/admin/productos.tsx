"use client";

import { useEffect, useMemo, useState } from "react";
import { Camera, ImagePlus, LayoutGrid, List, Loader2, Package, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { bs } from "@/lib/api";
import { errorCantidad, formatCantidad, pasoCantidad } from "@/lib/cantidad";
import { comprimirImagen, formatoBytes } from "@/lib/imagen";
import { nombreDe, type Producto, type UnidadMedida } from "@/lib/modelos";
import { BotonCamara, useHayCamara } from "@/components/scanner/codigo-input";
import { FotoCamara } from "@/components/scanner/foto-camara";
import { ImagenProducto } from "@/components/productos/tarjeta-producto";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type CambioFoto, type DatosProducto, useAdmin } from "./admin-store";
import {
  Buscador,
  Campo,
  ErrorEnvio,
  EstadoCarga,
  type FiltroEstado,
  pasaEstado,
  SinResultados,
  Titulo,
  useEnvio,
} from "./comun";
import { useParametroUrl } from "@/hooks/use-parametro-url";
import { usePreferencia } from "@/hooks/use-preferencia";
import { useLectorUsb } from "@/hooks/use-lector-usb";
import { esTactil } from "@/lib/tactil";

type Vista = "lista" | "tarjetas";
const VISTAS = ["lista", "tarjetas"] as const;

export function Productos() {
  const { productos, categorias, proveedores, cargando, error, guardarProducto } = useAdmin();
  const [q, setQ] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [proveedorId, setProveedorId] = useState("");
  const [estado, setEstado] = useState<FiltroEstado>("activos");
  const [editando, setEditando] = useState<Producto | "nuevo" | null>(null);
  const [vista, setVista] = usePreferencia<Vista>("vista-productos", "lista", VISTAS);

  // ?producto=ID (desde un aviso): abre ese producto una vez, cuando cargan los datos.
  const productoUrl = useParametroUrl("producto");
  const [urlAplicada, setUrlAplicada] = useState<string | null>(null);
  if (productoUrl && productoUrl !== urlAplicada && productos.length > 0) {
    const p = productos.find((x) => x.id === Number(productoUrl));
    setUrlAplicada(productoUrl);
    if (p) {
      setEstado("todos");
      setEditando(p);
    }
  }

  const texto = q.trim().toLowerCase();
  const visibles = productos.filter(
    (p) =>
      pasaEstado(estado, p.activo) &&
      (!categoriaId || p.categoriaId === Number(categoriaId)) &&
      (!proveedorId || p.proveedorId === Number(proveedorId)) &&
      (!texto || p.nombre.toLowerCase().includes(texto) || p.codigoBarras.includes(texto)),
  );
  const activos = productos.filter((p) => p.activo).length;

  // Filtros que dependen uno del otro: cada lista muestra solo las opciones
  // con productos según los demás filtros (estado y el otro desplegable), con
  // cuántos hay. La opción elegida se mantiene aunque quede en 0.
  const cuenta = (lista: Producto[], clave: (p: Producto) => number | null) => {
    const m = new Map<number, number>();
    for (const p of lista) {
      const k = clave(p);
      if (k != null) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const porEstado = productos.filter((p) => pasaEstado(estado, p.activo));
  const porCategoria = cuenta(
    porEstado.filter((p) => !proveedorId || p.proveedorId === Number(proveedorId)),
    (p) => p.categoriaId,
  );
  const porProveedor = cuenta(
    porEstado.filter((p) => !categoriaId || p.categoriaId === Number(categoriaId)),
    (p) => p.proveedorId,
  );
  const opcionesCategoria = categorias.filter((c) => porCategoria.has(c.id) || String(c.id) === categoriaId);
  const opcionesProveedor = proveedores.filter((p) => porProveedor.has(p.id) || String(p.id) === proveedorId);

  return (
    <>
      <Titulo descripcion={cargando ? "Cargando…" : `${activos} productos activos`}>Productos</Titulo>

      {/* Celular: buscador y "+" arriba; filtros debajo en dos columnas. */}
      <div className="flex flex-wrap items-center gap-3">
        <Buscador value={q} onChange={setQ} placeholder="Buscar por nombre o código de barras" />
        <Button className="sm:order-last" aria-label="Nuevo producto" onClick={() => setEditando("nuevo")}>
          <Plus /> <span className="hidden sm:inline">Nuevo producto</span>
        </Button>
        <div className="grid w-full grid-cols-2 gap-3 sm:contents">
        <div className="min-w-0 sm:w-44">
          <Select aria-label="Categoría" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value="">Categoría: Todas</option>
            {opcionesCategoria.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({porCategoria.get(c.id) ?? 0})
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0 sm:w-48">
          <Select aria-label="Proveedor" value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
            <option value="">Proveedor: Todos</option>
            {opcionesProveedor.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} ({porProveedor.get(p.id) ?? 0})
              </option>
            ))}
          </Select>
        </div>
        <div className="col-span-2 min-w-0 sm:col-span-1 sm:w-36">
          <Select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value as FiltroEstado)}>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
            <option value="todos">Todos</option>
          </Select>
        </div>
        </div>
      </div>

      {/* Forma de ver los productos, a la derecha justo encima del listado. */}
      <div className="-mb-2 flex justify-end">
        <SelectorVista vista={vista} onCambio={setVista} />
      </div>

      <EstadoCarga cargando={cargando} error={error} />
      {vista === "tarjetas" ? (
        visibles.length === 0 ? (
          <Card className="py-2">
            <CardContent className="px-2">
              <SinResultados>{cargando ? "…" : "No hay productos que coincidan."}</SinResultados>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 [&>*]:min-w-0">
            {visibles.map((p) => (
              <TarjetaAdmin
                key={p.id}
                producto={p}
                categoria={nombreDe(categorias, p.categoriaId)}
                proveedor={nombreDe(proveedores, p.proveedorId)}
                onClick={() => setEditando(p)}
              />
            ))}
          </div>
        )
      ) : (
      <Card className="py-2">
        <CardContent className="px-2">
          {visibles.length === 0 ? (
            <SinResultados>{cargando ? "…" : "No hay productos que coincidan."}</SinResultados>
          ) : (
            <>
            {/* Celular: lista; tocar un producto lo abre para editar. */}
            <ul className="divide-y sm:hidden">
              {visibles.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setEditando(p)}
                    aria-label={`Editar ${p.nombre}`}
                    className={`flex w-full items-center gap-3 px-2 py-2.5 text-left ${p.activo ? "" : "text-muted-foreground"}`}
                  >
                    <Miniatura url={p.fotoUrl} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{p.nombre}</span>
                        {!p.activo && <Badge variant="outline">Inactivo</Badge>}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {nombreDe(categorias, p.categoriaId)} · {nombreDe(proveedores, p.proveedorId)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm font-medium tabular-nums">
                        {bs.format(p.precio)}
                        <span className="text-muted-foreground text-xs font-normal"> /{p.unidadMedida === "kg" ? "kg" : "u"}</span>
                      </span>
                      {p.stock <= 0 ? (
                        <Badge variant="destructive">Agotado</Badge>
                      ) : p.stock <= p.stockMinimo ? (
                        <Badge variant="outline" className="tabular-nums text-amber-600">
                          {formatCantidad(p.stock, p.unidadMedida)} · bajo
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {formatCantidad(p.stock, p.unidadMedida)} en stock
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Categoría</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibles.map((p) => (
                  <TableRow key={p.id} className={p.activo ? "" : "text-muted-foreground"}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Miniatura url={p.fotoUrl} />
                        <span className="font-medium">{p.nombre}</span>
                        {!p.activo && <Badge variant="outline">Inactivo</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">{p.codigoBarras || "—"}</TableCell>
                    <TableCell>{nombreDe(categorias, p.categoriaId)}</TableCell>
                    <TableCell>{nombreDe(proveedores, p.proveedorId)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {bs.format(p.precio)}
                      <span className="text-muted-foreground text-xs"> /{p.unidadMedida === "kg" ? "kg" : "u"}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      {p.stock <= 0 ? (
                        <Badge variant="destructive">Agotado</Badge>
                      ) : p.stock <= p.stockMinimo ? (
                        <Badge variant="outline" className="tabular-nums text-amber-600">
                          {formatCantidad(p.stock, p.unidadMedida)} · bajo
                        </Badge>
                      ) : (
                        <span className="tabular-nums">{formatCantidad(p.stock, p.unidadMedida)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={`Editar ${p.nombre}`} onClick={() => setEditando(p)}>
                        <Pencil />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>
      )}

      <Modal
        open={editando !== null}
        onOpenChange={(o) => !o && setEditando(null)}
        titulo={editando === "nuevo" ? "Nuevo producto" : "Editar producto"}
        descripcion={
          editando === "nuevo"
            ? "El stock se suma registrando una compra (o con un ajuste de inventario)."
            : undefined
        }
        className="max-w-3xl"
      >
        {editando !== null && (
          <FormProducto
            key={editando === "nuevo" ? "nuevo" : editando.id}
            inicial={editando === "nuevo" ? null : editando}
            onGuardar={async (p, foto) => {
              await guardarProducto(p, foto);
              setEditando(null);
            }}
          />
        )}
      </Modal>
    </>
  );
}

/** Botones para ver los productos como lista o como tarjetas. */
function SelectorVista({ vista, onCambio }: { vista: Vista; onCambio: (v: Vista) => void }) {
  const opciones = [
    { valor: "lista", etiqueta: "Ver como lista", Icono: List },
    { valor: "tarjetas", etiqueta: "Ver como tarjetas", Icono: LayoutGrid },
  ] as const;
  return (
    <div role="group" aria-label="Forma de ver los productos" className="bg-muted flex shrink-0 rounded-md p-0.5">
      {opciones.map(({ valor, etiqueta, Icono }) => (
        <button
          key={valor}
          type="button"
          aria-label={etiqueta}
          title={etiqueta}
          aria-pressed={vista === valor}
          onClick={() => onCambio(valor)}
          className={cn(
            "focus-visible:ring-ring/50 flex h-8 w-9 items-center justify-center rounded-[5px] transition-colors outline-none focus-visible:ring-[3px] [&_svg]:size-4",
            vista === valor
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icono />
        </button>
      ))}
    </div>
  );
}

/** Tarjeta de un producto en el panel; tocarla lo abre para editar. */
function TarjetaAdmin({
  producto: p,
  categoria,
  proveedor,
  onClick,
}: {
  producto: Producto;
  categoria: string;
  proveedor: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Editar ${p.nombre}`}
      className={cn(
        "bg-card hover:bg-accent focus-visible:ring-ring/50 relative flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors outline-none focus-visible:ring-[3px]",
        !p.activo && "text-muted-foreground opacity-75",
      )}
    >
      <ImagenProducto producto={p} className="aspect-square h-auto w-full" />
      {!p.activo && (
        <Badge variant="secondary" className="absolute top-3 left-3 shadow-sm">
          Inactivo
        </Badge>
      )}
      <div className="flex flex-1 flex-col gap-1 px-1">
        <span className="line-clamp-2 text-sm leading-tight font-medium">{p.nombre}</span>
        <span className="text-muted-foreground truncate text-xs">
          {categoria} · {proveedor}
        </span>
        {p.codigoBarras && (
          <span className="text-muted-foreground truncate font-mono text-[11px]">{p.codigoBarras}</span>
        )}
        <span className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1 pt-1">
          <span className="font-semibold tabular-nums">
            {bs.format(p.precio)}
            <span className="text-muted-foreground text-xs font-normal"> /{p.unidadMedida === "kg" ? "kg" : "u"}</span>
          </span>
          {p.stock <= 0 ? (
            <Badge variant="destructive">Agotado</Badge>
          ) : p.stock <= p.stockMinimo ? (
            <Badge variant="outline" className="tabular-nums text-amber-600">
              {formatCantidad(p.stock, p.unidadMedida)} · bajo
            </Badge>
          ) : (
            <span className="text-muted-foreground text-xs tabular-nums">
              {formatCantidad(p.stock, p.unidadMedida)} en stock
            </span>
          )}
        </span>
      </div>
    </button>
  );
}

function Miniatura({ url }: { url: string | null }) {
  return (
    <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- imagen servida por la API
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <Package className="size-4" />
      )}
    </span>
  );
}

function FormProducto({
  inicial,
  onGuardar,
}: {
  inicial: Producto | null;
  onGuardar: (p: DatosProducto, foto: CambioFoto) => Promise<void>;
}) {
  const { categorias, proveedores, productos } = useAdmin();
  const { enviando, error, ejecutar } = useEnvio();
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [codigo, setCodigo] = useState(inicial?.codigoBarras ?? "");
  const [descripcion, setDescripcion] = useState(inicial?.descripcion ?? "");
  const [categoriaId, setCategoriaId] = useState(inicial ? String(inicial.categoriaId) : "");
  const [proveedorId, setProveedorId] = useState(inicial?.proveedorId ? String(inicial.proveedorId) : "");
  const [precio, setPrecio] = useState(inicial ? String(inicial.precio) : "");
  const [unidad, setUnidad] = useState<UnidadMedida>(inicial?.unidadMedida ?? "unidad");
  const [stockMinimo, setStockMinimo] = useState(inicial?.stockMinimo ? String(inicial.stockMinimo) : "");
  const [activo, setActivo] = useState(inicial?.activo ?? true);
  const [foto, setFoto] = useState<CambioFoto>({ tipo: "mantener" });
  // Lector USB/Bluetooth con el formulario abierto y ningún campo seleccionado.
  useLectorUsb(setCodigo, { enDialogo: true });

  // En la BD el código de barras es único.
  const codigoRepetido =
    !!codigo.trim() && productos.find((p) => p.codigoBarras === codigo.trim() && p.id !== inicial?.id);

  // Mismas reglas que la BD (trg_validar_unidad_producto).
  const errorMinimo =
    stockMinimo !== "" && Number(stockMinimo) !== 0 ? errorCantidad(Number(stockMinimo), unidad) : null;
  const errorUnidad =
    unidad === "unidad" && inicial && !Number.isInteger(inicial.stock)
      ? `Tiene ${formatCantidad(inicial.stock, "kg")} en stock: no puede pasar a venderse por unidad.`
      : null;

  const valido =
    nombre.trim() &&
    categoriaId &&
    proveedorId &&
    precio !== "" &&
    Number(precio) > 0 &&
    !codigoRepetido &&
    !errorMinimo &&
    !errorUnidad;

  return (
    <form
      className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valido) return;
        void ejecutar(() =>
          onGuardar(
            {
              id: inicial?.id,
              nombre,
              codigoBarras: codigo,
              descripcion,
              categoriaId: Number(categoriaId),
              proveedorId: Number(proveedorId),
              precio: Number(precio),
              unidadMedida: unidad,
              stockMinimo: Number(stockMinimo) || 0,
              activo,
            },
            foto,
          ),
        );
      }}
    >
      <div className="flex flex-col gap-4">
        <Campo label="Nombre" htmlFor="pr-nombre">
          <Input id="pr-nombre" required autoFocus={!esTactil()} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <Campo label="Código de barras" htmlFor="pr-codigo">
          <div className="flex gap-2">
            <Input
              id="pr-codigo"
              inputMode="numeric"
              className="font-mono"
              placeholder="Opcional (granel, pan…)"
              value={codigo}
              aria-invalid={!!codigoRepetido}
              onChange={(e) => setCodigo(e.target.value)}
              // El lector termina con Enter: aquí no debe guardar el formulario.
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
            <BotonCamara onDetectado={setCodigo} />
          </div>
          {codigoRepetido && <p className="text-destructive text-xs">Ese código ya es de {codigoRepetido.nombre}.</p>}
        </Campo>
        <Campo label="Descripción" htmlFor="pr-desc">
          <Textarea id="pr-desc" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Categoría" htmlFor="pr-cat">
            <Select id="pr-cat" required value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
              <option value="">Elegir…</option>
              {categorias
                .filter((c) => c.activa || String(c.id) === categoriaId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
            </Select>
          </Campo>
          <Campo label="Proveedor" htmlFor="pr-prov">
            <Select id="pr-prov" required value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
              <option value="">Elegir…</option>
              {proveedores
                .filter((p) => p.activo || String(p.id) === proveedorId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
            </Select>
          </Campo>
        </div>
        {inicial && (
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>
              Producto activo
              <span className="text-muted-foreground block text-xs">Los inactivos no se venden ni salen en el catálogo.</span>
            </span>
            <Switch checked={activo} onCheckedChange={setActivo} />
          </label>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <Campo label="Foto">
          <SelectorFoto actual={inicial?.fotoUrl ?? null} cambio={foto} onCambio={setFoto} />
        </Campo>
        <Campo label="Precio de venta" htmlFor="pr-precio">
          <div className="flex items-center gap-2">
            <Input
              id="pr-precio"
              type="number"
              min={0}
              step="0.01"
              required
              placeholder="Bs"
              className="tabular-nums"
              value={precio}
              onChange={(e) => setPrecio(e.target.value)}
            />
            <span className="text-muted-foreground text-sm">por</span>
            <div className="w-28 shrink-0">
              <Select aria-label="Unidad de venta" value={unidad} onChange={(e) => setUnidad(e.target.value as UnidadMedida)}>
                <option value="unidad">Unidad</option>
                <option value="kg">Kg</option>
              </Select>
            </div>
          </div>
        </Campo>
        {errorUnidad && <p className="text-destructive -mt-2 text-xs">{errorUnidad}</p>}
        <Campo label={unidad === "kg" ? "Stock mínimo en kg (para alertas)" : "Stock mínimo (para alertas)"} htmlFor="pr-min">
          <Input
            id="pr-min"
            type="number"
            {...pasoCantidad(unidad)}
            min={0}
            placeholder="0"
            className="tabular-nums"
            value={stockMinimo}
            aria-invalid={!!errorMinimo}
            onChange={(e) => setStockMinimo(e.target.value)}
          />
          {errorMinimo && <p className="text-destructive text-xs">{errorMinimo}</p>}
        </Campo>
        {/* Escritorio: el botón va al pie de la columna derecha. */}
        <div className="mt-auto hidden flex-col gap-4 md:flex">
          <ErrorEnvio>{error}</ErrorEnvio>
          <Button type="submit" size="lg" disabled={!valido || enviando}>
            {enviando ? "Guardando…" : "Guardar producto"}
          </Button>
        </div>
      </div>

      {/* Celular: barra fija al pie del modal, siempre a la vista mientras se llenan los campos. */}
      <div className="bg-background sticky bottom-0 z-10 -mx-6 -mb-6 flex flex-col gap-2 border-t px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
        <ErrorEnvio>{error}</ErrorEnvio>
        <Button type="submit" size="lg" className="w-full" disabled={!valido || enviando}>
          {enviando ? "Guardando…" : "Guardar producto"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Foto del producto: desde un archivo del equipo o con la cámara. Se
 * comprime en el navegador (WebP, ≤ 1024 px, ~200 KB) antes de subirla.
 */
function SelectorFoto({
  actual,
  cambio,
  onCambio,
}: {
  actual: string | null;
  cambio: CambioFoto;
  onCambio: (c: CambioFoto) => void;
}) {
  const hayCamara = useHayCamara();
  const [camara, setCamara] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // URL temporal para la vista previa de la foto nueva; se libera al cambiar.
  const vistaPrevia = useMemo(() => (cambio.tipo === "subir" ? URL.createObjectURL(cambio.blob) : null), [cambio]);
  useEffect(() => () => void (vistaPrevia && URL.revokeObjectURL(vistaPrevia)), [vistaPrevia]);

  const procesar = async (original: Blob) => {
    setProcesando(true);
    setError(null);
    try {
      const r = await comprimirImagen(original);
      onCambio({ tipo: "subir", blob: r.blob });
      setInfo(`${r.ancho}×${r.alto} · ${formatoBytes(r.original)} → ${formatoBytes(r.blob.size)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProcesando(false);
    }
  };

  const url = cambio.tipo === "subir" ? vistaPrevia : cambio.tipo === "quitar" ? null : actual;

  return (
    // Celular: miniatura a la izquierda y botones a la derecha (no un cuadrado de todo el ancho).
    <div className="flex items-start gap-3 md:flex-col md:items-stretch md:gap-2">
      <div className="bg-muted/40 relative flex aspect-square size-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border md:size-auto md:w-full">
        {procesando ? (
          <span className="text-muted-foreground flex flex-col items-center gap-2 text-center text-xs md:flex-row md:text-sm">
            <Loader2 className="size-4 animate-spin" /> Comprimiendo…
          </span>
        ) : url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local o imagen de la API */}
            <img src={url} alt="Foto del producto" className="size-full object-cover" />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="absolute top-1.5 right-1.5 size-7 md:top-2 md:right-2 md:size-9"
              aria-label="Quitar foto"
              onClick={() => {
                onCambio(actual ? { tipo: "quitar" } : { tipo: "mantener" });
                setInfo(null);
              }}
            >
              <Trash2 />
            </Button>
          </>
        ) : (
          <span className="text-muted-foreground flex flex-col items-center gap-1 text-xs md:gap-2 md:text-sm">
            <ImagePlus className="size-6 md:size-8" /> Sin foto
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <Button type="button" variant="outline" size="sm" asChild>
          <label className="cursor-pointer">
            <Upload /> Archivo
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = ""; // permite volver a elegir el mismo archivo
                if (f) void procesar(f);
              }}
            />
          </label>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={hayCamara === false}
          title={hayCamara === false ? "No se detectó una cámara" : undefined}
          onClick={() => setCamara(true)}
        >
          <Camera /> Cámara
        </Button>
      </div>
      {info && <p className="text-muted-foreground text-xs tabular-nums">{info}</p>}
      {error && <p className="text-destructive text-xs">{error}</p>}
      </div>
      <FotoCamara
        open={camara}
        onOpenChange={setCamara}
        onCaptura={(blob) => {
          setCamara(false);
          void procesar(blob);
        }}
      />
    </div>
  );
}
