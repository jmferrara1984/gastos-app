# Bitácora · Motor de finanzas personales ("Mis gastos")

Registro de decisiones y cambios de diseño, código y base de datos. Lo lee FEBO una vez por día (encargo E-009 de Andexia).
Cada sesión de trabajo actualiza la tabla "Estado actual" y suma su entrada abajo, la más nueva primero.
Repositorio público: acá no van montos, nombres de personas, datos personales ni claves.

**Versión:** mayor = cambio del modelo de datos que no es compatible · menor = función, tabla o columna nueva · parche = arreglo.

## Estado actual

| | |
|---|---|
| Versión vigente | v1.2 (04/12/2026) |
| Etapa | En construcción, en uso propio de Juan (Unidad 2 de Andexia) |
| Sitio | https://jmferrara1984.github.io/gastos-app/ (GitHub Pages, rama `main`) |
| Base | Supabase propio de la app (la conexión se carga con un link, no está en el repo) |
| SQL corrido en la base | `supabase/schema.sql` |
| Tareas automáticas | "Actualizar promos": todos los días 7:00 (Argentina) |
| Copia de seguridad | No tiene todavía |
| Portal Andexia | Línea "Motor de finanzas personales" y solución "Mis gastos" (alta 09/12/2026) |
| **Próximo paso** | Revisión de 30 días el 30/12/2026: seguir como uso propio o pensarla como producto (fecha calculada desde el arranque, a confirmar por Juan) |
| **Bloqueo** | Ninguno |
| **Lo comercial** | Sin precio ni clientes: hoy es de uso propio |

---

## Sesión · 2026-12-09 · Conexión con Andexia y FEBO
- **Tipo:** Decisión
- **Qué cambió:** se suma esta bitácora y `CLAUDE.md` con la regla de cerrar cada sesión actualizando "Estado actual". La app se da de alta en el Portal de Andexia como línea de la Unidad 2 y como solución con control de cada hora.
- **Por qué y quién decidió:** Juan, 09/12/2026: "actualizalo en el hub y que quedes conectado al proyecto".
- **Dónde:** este PR. Portal: altas hechas por Claude con el conector.
- **Cómo volver atrás:** revert del PR; borrar las dos filas en el Portal.

## v1.2 · 2026-12-04 · Presupuesto aparte para pagos de un tercero
- **Tipo:** Código
- **Qué cambió:** ingresos y pagos de un tercero en un presupuesto separado, que no suma al mes ni al cupo diario y arrastra su saldo entre ciclos.
- **Dónde:** PR #2.
- **Cómo volver atrás:** revert del PR.

## v1.1 · 2026-12-02 · Editar y eliminar gastos, categorías desde la app
- **Tipo:** Código
- **Dónde:** PR #1.
- **Cómo volver atrás:** revert del PR.

## v1.0 · 2026-11-30 · Primera versión
- **Tipo:** Código · Base de datos
- **Qué cambió:** PWA con Supabase (cada usuario ve solo sus filas), plan del ciclo por link, débito y Visa solo para cuotas, cupo diario, promos de MODO con avisos al calendario y tareas del mes.
- **Dónde:** commits del 30/11/2026 en `main`.
