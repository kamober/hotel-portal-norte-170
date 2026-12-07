// Conector de Claude para el Hotel Portal Norte 170: registrar gastos y abonos, y consultar las finanzas hablando con Claude.
// URL del conector: https://<sitio>/mcp/<token>   (el token se genera en el panel: Alojamiento → Conectar con Claude)
import { getStore } from "@netlify/blobs";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { handleMcp, tokenOf, ToolError } from "../../lib/mcp-core.mjs";

export const config = { path: ["/mcp", "/mcp/*"] };

const data = () => getStore({ name: "portal-norte", consistency: "strong" });
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, MONTH_RE = /^\d{4}-\d{2}$/;
const CATS = ["Servicios públicos (agua, luz, gas)", "Internet, TV y telefonía", "Arriendo / administración", "Aseo e insumos de limpieza", "Lavandería", "Alimentos y cafetería",
  "Mantenimiento y reparaciones", "Dotación (sábanas, toallas, menaje)", "Nómina y honorarios", "Comisiones de canales (Booking, Airbnb)", "Impuestos, seguros y trámites", "Publicidad y software", "Otros"];
const XPAY = ["Efectivo", "Transferencia", "Nequi / Daviplata", "Tarjeta", "Débito automático", "Otro"];
const PAY = ["Efectivo", "Transferencia", "Nequi / Daviplata", "Tarjeta", "Cobrado por el canal", "Otro"];

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const str = (v, n = 200) => (v == null ? "" : String(v).trim().slice(0, n));
const cop = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CO");
const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const addDays = (d, n) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const diff = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const daysIn = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const genId = (p) => p + "-" + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
const fail = (m) => { throw new ToolError(m); };

async function listJSON(store, prefix) {
  const { blobs } = await store.list({ prefix });
  return (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean);
}
function amount(v) {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000_000) fail("El valor debe ser un número mayor que cero, en pesos (por ejemplo 85000).");
  return Math.round(n);
}
const dateOr = (v) => { if (v == null || v === "") return today(); if (!DATE_RE.test(String(v))) fail("La fecha debe ir en formato AAAA-MM-DD."); return String(v); };
// Categoría: se acepta una de la lista (sin importar tildes o mayúsculas, o por coincidencia parcial) o una nueva.
function category(v) {
  const t = str(v, 60); if (!t) fail("Falta la categoría del gasto.");
  const f = fold(t); return CATS.find((c) => fold(c) === f) || CATS.find((c) => fold(c).includes(f) || f.includes(fold(c).split(" ")[0])) || t;
}
const method = (v, list, dflt) => { const f = fold(v); return list.find((x) => fold(x) === f) || list.find((x) => f && fold(x).includes(f)) || (v ? "Otro" : dflt); };
const xLine = (x) => `${x.id} · ${x.date} · ${cop(x.amount)} · ${x.category} · ${x.concept}${x.provider ? " · " + x.provider : ""}${x.method ? " · " + x.method : ""}${x.photoId ? " · con recibo" : ""}`;

async function guestsMap(store) { return Object.fromEntries((await listJSON(store, "guests/")).map((g) => [g.id, `${g.first || ""} ${g.last || ""}`.trim()])); }
const resGuest = (r, G) => (r.guestId && G[r.guestId]) || r.guestName || "Sin nombre";

const tools = [
  {
    name: "registrar_gasto", title: "Registrar gasto del hotel",
    description: "Registra un gasto (egreso) del Hotel Portal Norte 170 en Finanzas. Úsalo cuando el usuario diga que pagó o compró algo para el hotel. Si no dice la fecha, es hoy. Elige la categoría de la lista que más se parezca; si ninguna encaja, usa una nueva corta. Antes de registrar, si falta el valor o el concepto, pregúntalo. Después confirma lo registrado en una frase.",
    inputSchema: { type: "object", required: ["valor", "concepto", "categoria"], properties: {
      valor: { type: "number", description: "Valor en pesos colombianos, sin puntos (ej. 85000)." },
      concepto: { type: "string", description: "Qué se pagó (ej. «Recibo de luz de noviembre», «Detergente y cloro»)." },
      categoria: { type: "string", description: "Una de: " + CATS.join("; ") + ". O una nueva si ninguna encaja." },
      fecha: { type: "string", description: "AAAA-MM-DD. Por defecto hoy (hora de Bogotá)." },
      proveedor: { type: "string", description: "A quién se le pagó (ej. Enel, Éxito)." },
      forma_pago: { type: "string", enum: XPAY },
      nota: { type: "string" },
      gasto_fijo: { type: "boolean", description: "true si se repite cada mes (arriendo, servicios, internet)." },
    } },
    async run(a) {
      const store = data(), id = genId("X"), now = new Date().toISOString();
      const x = { amount: amount(a.valor), date: dateOr(a.fecha), category: category(a.categoria), concept: str(a.concepto, 160) || fail("Falta el concepto del gasto."),
        provider: str(a.proveedor, 120), method: method(a.forma_pago, XPAY, "Efectivo"), note: str(a.nota, 500), photoId: "", fixed: a.gasto_fijo === true, by: "claude", createdAt: now, id, updatedAt: now };
      await store.setJSON("exp/" + id, x);
      return `Gasto registrado: ${xLine(x)}. Se puede adjuntar la foto del recibo desde el panel (Finanzas) o el bot de Telegram.`;
    },
  },
  {
    name: "listar_gastos", title: "Ver gastos del hotel", annotations: { readOnlyHint: true },
    description: "Lista los gastos del hotel de un mes (por defecto el mes actual), con su id para corregirlos o borrarlos, y el total por categoría.",
    inputSchema: { type: "object", properties: { mes: { type: "string", description: "AAAA-MM. Por defecto el mes actual." }, categoria: { type: "string" }, texto: { type: "string", description: "Busca en concepto o proveedor." } } },
    async run(a) {
      const ym = MONTH_RE.test(a.mes || "") ? a.mes : today().slice(0, 7);
      let xs = (await listJSON(data(), "exp/")).filter((x) => (x.date || "").startsWith(ym));
      if (a.categoria) { const f = fold(a.categoria); xs = xs.filter((x) => fold(x.category).includes(f)); }
      if (a.texto) { const f = fold(a.texto); xs = xs.filter((x) => fold(x.concept + " " + x.provider).includes(f)); }
      xs.sort((p, q) => (q.date || "").localeCompare(p.date || ""));
      if (!xs.length) return `No hay gastos registrados en ${ym}${a.categoria || a.texto ? " con ese filtro" : ""}.`;
      const byCat = {}; xs.forEach((x) => (byCat[x.category] = (byCat[x.category] || 0) + x.amount));
      const total = xs.reduce((s, x) => s + x.amount, 0);
      return `Gastos de ${ym}: ${xs.length}, total ${cop(total)}.\nPor categoría: ${Object.entries(byCat).sort((p, q) => q[1] - p[1]).map(([c, v]) => `${c} ${cop(v)}`).join("; ")}.\n\n${xs.slice(0, 80).map(xLine).join("\n")}${xs.length > 80 ? `\n… y ${xs.length - 80} más.` : ""}`;
    },
  },
  {
    name: "corregir_gasto", title: "Corregir un gasto",
    description: "Cambia datos de un gasto ya registrado. Necesita el id (búscalo antes con listar_gastos). Solo se cambian los campos que se envíen.",
    inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string" }, valor: { type: "number" }, concepto: { type: "string" }, categoria: { type: "string" }, fecha: { type: "string" }, proveedor: { type: "string" }, forma_pago: { type: "string", enum: XPAY }, nota: { type: "string" }, gasto_fijo: { type: "boolean" } } },
    async run(a) {
      const store = data(), id = str(a.id, 64); const x = /^[A-Za-z0-9_-]+$/.test(id) && (await store.get("exp/" + id, { type: "json" }));
      if (!x) fail("No encontré ese gasto. Búscalo con listar_gastos.");
      if (a.valor != null) x.amount = amount(a.valor);
      if (a.concepto != null) x.concept = str(a.concepto, 160) || x.concept;
      if (a.categoria != null) x.category = category(a.categoria);
      if (a.fecha != null) x.date = dateOr(a.fecha);
      if (a.proveedor != null) x.provider = str(a.proveedor, 120);
      if (a.forma_pago != null) x.method = method(a.forma_pago, XPAY, x.method);
      if (a.nota != null) x.note = str(a.nota, 500);
      if (a.gasto_fijo != null) x.fixed = a.gasto_fijo === true;
      x.updatedAt = new Date().toISOString();
      await store.setJSON("exp/" + id, x);
      return "Gasto actualizado: " + xLine(x);
    },
  },
  {
    name: "eliminar_gasto", title: "Eliminar un gasto", annotations: { destructiveHint: true },
    description: "Borra un gasto registrado por error. Confirma con el usuario antes de borrar. Necesita el id (de listar_gastos).",
    inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string" } } },
    async run(a) {
      const store = data(), id = str(a.id, 64); const x = /^[A-Za-z0-9_-]+$/.test(id) && (await store.get("exp/" + id, { type: "json" }));
      if (!x) fail("No encontré ese gasto.");
      await store.delete("exp/" + id);
      if (x.photoId) await getStore({ name: "portal-norte-ids", consistency: "strong" }).delete(x.photoId).catch(() => {});
      return "Gasto eliminado: " + xLine(x);
    },
  },
  {
    name: "buscar_reservas", title: "Buscar reservas", annotations: { readOnlyHint: true },
    description: "Busca reservas del hotel por nombre del huésped, número de habitación o código, o las que están vigentes en una fecha. Devuelve código, huésped, habitación, fechas, total, abonado y saldo. Úsalo antes de registrar_abono.",
    inputSchema: { type: "object", properties: { texto: { type: "string", description: "Nombre, habitación (ej. 203) o código de reserva." }, fecha: { type: "string", description: "AAAA-MM-DD: reservas que ocupan esa noche. Si no hay texto ni fecha, muestra las de hoy y próximas." } } },
    async run(a) {
      const store = data(), [res, rooms, G] = await Promise.all([listJSON(store, "res/"), listJSON(store, "rooms/"), guestsMap(store)]);
      const R = Object.fromEntries(rooms.map((r) => [r.id, r])), t = today();
      let list = res.filter((r) => r.status !== "cancelada");
      if (a.texto) { const f = fold(a.texto); list = list.filter((r) => fold(`${resGuest(r, G)} ${r.id} ${R[r.roomId]?.number || ""} ${r.externalRef || ""}`).includes(f)); }
      if (a.fecha && DATE_RE.test(a.fecha)) list = list.filter((r) => r.checkIn <= a.fecha && a.fecha < r.checkOut);
      if (!a.texto && !a.fecha) list = list.filter((r) => r.checkOut >= t);
      list.sort((p, q) => (a.texto ? q.checkIn.localeCompare(p.checkIn) : p.checkIn.localeCompare(q.checkIn)));
      if (!list.length) return "No encontré reservas con esos datos.";
      return list.slice(0, 30).map((r) => `${r.id} · ${resGuest(r, G)} · hab. ${R[r.roomId]?.number || "?"} · ${r.checkIn} → ${r.checkOut} · ${r.status} · total ${cop(r.total)} · abonado ${cop(r.paid)} · saldo ${cop((Number(r.total) || 0) - (Number(r.paid) || 0))}${r.groupId ? " · grupo " + r.groupId : ""}`).join("\n");
    },
  },
  {
    name: "registrar_abono", title: "Registrar pago de una reserva",
    description: "Registra un ingreso: un pago o abono que hizo un huésped a su reserva (queda verificado y suma al abonado). Busca primero la reserva con buscar_reservas y confirma con el usuario si hay varias coincidencias.",
    inputSchema: { type: "object", required: ["reserva", "valor"], properties: {
      reserva: { type: "string", description: "Código de la reserva (ej. PN-ABC123)." }, valor: { type: "number", description: "Valor en pesos." },
      medio: { type: "string", enum: PAY }, fecha: { type: "string", description: "AAAA-MM-DD. Por defecto hoy." }, referencia: { type: "string" }, nota: { type: "string" },
    } },
    async run(a) {
      const store = data(), id = str(a.reserva, 64);
      const r = /^[A-Za-z0-9_-]+$/.test(id) && (await store.get("res/" + id, { type: "json" }));
      if (!r) fail("No encontré esa reserva. Búscala con buscar_reservas.");
      if (r.status === "cancelada") fail("Esa reserva está cancelada.");
      if ((r.payments || []).length >= 30) fail("Esta reserva ya tiene demasiados pagos registrados.");
      const p = { id: "P" + Date.now().toString(36).toUpperCase() + randomUUID().slice(0, 3).toUpperCase(), amount: amount(a.valor), method: method(a.medio, PAY, "Efectivo"),
        date: dateOr(a.fecha), ref: str(a.referencia, 60), note: str(a.nota, 300), photoId: "", by: "claude", status: "verificado", at: new Date().toISOString() };
      const next = { ...r, payments: [...(r.payments || []), p], paid: (Number(r.paid) || 0) + p.amount, payMethod: p.method, updatedAt: p.at };
      await store.setJSON("res/" + r.id, next);
      try { const cs = await import("../../lib/calsync.mjs"); await cs.syncOne(store, next); } catch (_) {}
      const G = await guestsMap(store);
      return `Abono registrado a ${r.id} (${resGuest(r, G)}): ${cop(p.amount)} por ${p.method} el ${p.date}. Abonado ${cop(next.paid)} · saldo ${cop((Number(next.total) || 0) - next.paid)}.`;
    },
  },
  {
    name: "resumen_finanzas", title: "Resumen financiero del hotel", annotations: { readOnlyHint: true },
    description: "Resumen de un mes (por defecto el actual) o de un año: ventas (reservas repartidas por noche), lo cobrado, gastos por categoría, utilidad, margen y ocupación. Úsalo cuando pregunten cómo va el hotel, si es rentable, cuánto se ha gastado o vendido.",
    inputSchema: { type: "object", properties: { mes: { type: "string", description: "AAAA-MM. Por defecto el mes actual." }, anio: { type: "string", description: "AAAA para el año completo (en lugar de mes)." } } },
    async run(a) {
      const store = data(), [res, rooms, xs] = await Promise.all([listJSON(store, "res/"), listJSON(store, "rooms/"), listJSON(store, "exp/")]);
      const year = /^\d{4}$/.test(a.anio || "") ? a.anio : null, ym = year ? null : (MONTH_RE.test(a.mes || "") ? a.mes : today().slice(0, 7));
      const inP = (d) => (year ? d.startsWith(year) : d.startsWith(ym));
      const label = year ? `el año ${year}` : ym;
      let sales = 0, nights = 0, cash = 0; const byRoom = {}, R = Object.fromEntries(rooms.map((r) => [r.id, r]));
      for (const r of res) {
        if (r.status === "cancelada" || !r.checkIn || !r.checkOut) continue;
        const n = Math.max(1, diff(r.checkIn, r.checkOut)), per = (Number(r.total) || 0) / n;
        for (let i = 0; i < n; i++) if (inP(addDays(r.checkIn, i))) { sales += per; nights++; const k = R[r.roomId]?.number || "?"; byRoom[k] = (byRoom[k] || 0) + per; }
        for (const p of r.payments || []) if (p.status === "verificado" && inP(p.date || "")) cash += Number(p.amount) || 0;
      }
      const ex = xs.filter((x) => inP(x.date || "")), out = ex.reduce((s, x) => s + (Number(x.amount) || 0), 0);
      const byCat = {}; ex.forEach((x) => (byCat[x.category] = (byCat[x.category] || 0) + x.amount));
      const days = year ? (Number(year) % 4 === 0 ? 366 : 365) : daysIn(ym), cap = Math.max(1, rooms.length) * days;
      const util = sales - out;
      return [`Resumen de ${label} (Hotel Portal Norte 170):`,
        `Ventas ${cop(sales)} · ${nights} noches vendidas · ocupación ${Math.round((nights / cap) * 100)}% · tarifa promedio ${cop(nights ? sales / nights : 0)}`,
        `Gastos ${cop(out)} (${ex.length} registros)`,
        `Utilidad ${cop(util)} · margen ${sales ? Math.round((util / sales) * 100) : 0}%  → ${util >= 0 ? "rentable" : "con pérdida"}`,
        `Pagos cobrados registrados con fecha en el periodo: ${cop(cash)}`,
        `Gastos por categoría: ${Object.entries(byCat).sort((p, q) => q[1] - p[1]).map(([c, v]) => `${c} ${cop(v)}`).join("; ") || "ninguno"}`,
        `Ventas por habitación: ${Object.entries(byRoom).sort((p, q) => q[1] - p[1]).map(([k, v]) => `${k} ${cop(v)}`).join("; ") || "ninguna"}`,
        ...(ex.length ? [] : ["Ojo: no hay gastos registrados en el periodo, así que la utilidad aparece más alta de lo real."])].join("\n");
    },
  },
];

const server = {
  name: "portal-norte-170", title: "Hotel Portal Norte 170", version: "1.0.0", tools,
  instructions: "Herramientas de contabilidad del Hotel Portal Norte 170 (Bogotá, 10 habitaciones). Valores en pesos colombianos. Fechas en hora de Bogotá. Los gastos van con registrar_gasto; los pagos de huéspedes con registrar_abono (busca primero la reserva). Confirma en una frase corta lo que quedó registrado, porque el usuario suele hablar por voz.",
};

async function storedToken() { try { return (await data().get("mcp/token", { type: "json" }))?.token || ""; } catch { return ""; } }
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && x.length >= 24 && timingSafeEqual(x, y); };

export default async (req) => {
  if (req.method === "OPTIONS") return handleMcp(req, server);
  const tok = await storedToken();
  if (!tok || !same(tokenOf(req), tok)) return new Response(JSON.stringify({ error: "Conector no autorizado. Genera el enlace en el panel: Alojamiento → Conectar con Claude." }), { status: 401, headers: { "Content-Type": "application/json" } });
  return handleMcp(req, server);
};
