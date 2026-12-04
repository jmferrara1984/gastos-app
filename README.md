# Mis gastos

App web instalable (PWA) para controlar los gastos del mes contra el resumen de la tarjeta: cuánto queda para gastar hasta el cierre, cómo va cada categoría contra su presupuesto, el súper semana por semana, y el sueldo contra la hipoteca y el alquiler.

## Usarla en el celular

1. Abrí la app desde el link de GitHub Pages.
2. La primera vez tocá **Crear mi cuenta** con tu mail y una contraseña. Te llega un mail de confirmación: tocá el link y volvé a entrar.
3. Abrí el link de tu plan (te lo paso por el chat) o completá los montos en **Ajustes**.
4. Instalala: en Android, menú ⋮ → *Agregar a la pantalla principal*. En iPhone, Safari → Compartir → *Agregar a inicio*.

## Cómo está hecha

- HTML, CSS y JavaScript sin build. `index.html`, `app.css`, `app.js`.
- Datos en Supabase (`config.js`). El esquema y las reglas de acceso están en `supabase/schema.sql`: cada tabla tiene RLS y cada usuario ve solo sus filas.
- `sw.js` guarda la app para que abra sin señal; los datos se leen de la última copia y se guardan cuando vuelve la conexión.
- En el repo no hay montos ni datos personales: el plan se carga después de entrar.

## Plan del ciclo

El plan es un JSON guardado en `planes.datos`:

```json
{
  "nombre": "Resumen de enero",
  "inicio": "2026-11-27", "cierre": "2026-12-23", "vence": "2027-01-04",
  "resguardo": 0, "yaEntro": 0, "cuotas": 0, "serviciosTarjeta": 0, "topeSuperSemana": 0,
  "categorias": [{ "clave": "super", "nombre": "Súper", "presupuesto": 0 }],
  "fijos": [{ "clave": "hipoteca", "nombre": "Hipoteca", "monto": 0 }],
  "sueldoEsperado": 0,
  "reintegro": { "nombre": "Reintegro", "monto": 0 }
}
```

Un link `https://…/#plan=<JSON en base64url>` ofrece cargarlo al abrir la app.

El mes se paga con débito, MODO o efectivo y se descuenta de las categorías. La Visa queda para cuotas: `resguardo` es lo apartado para el resumen, y el margen es ese resguardo menos lo que ya entró, las cuotas, los débitos automáticos (`serviciosTarjeta`) y los gastos cargados con medio Visa.

## Promos

`scripts/promos.py` lee el mapa público de promos de MODO y arma `promos.json` (lo que muestra la app) y `promos.ics` (avisos para el calendario: la noche anterior y el mismo día). Marca si cada promo acepta débito. La acción `Actualizar promos` lo corre todos los días.

## Tareas del mes

La tabla `tareas` guarda tildes por mes sin montos (por ejemplo, pagos que se hacen con plata de otra persona). La lista sale de `tareasMama` en el plan o, si no está, de la que trae la app.

## Plata de Nora

El alquiler de Nora se carga como ingreso con concepto `Nora` y lo que se paga para ella con la categoría `nora`. Es un presupuesto aparte: no suma a los ingresos propios, no cuenta en el presupuesto del mes ni en el cupo diario, y el saldo se arrastra entre ciclos (se suman los movimientos de todos los planes). Se ve en Cuenta y en una línea de Hoy. Si se paga con Visa, igual cuenta en el margen de la tarjeta.
