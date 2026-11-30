#!/usr/bin/env python3
"""Genera promos.json con las promos de MODO para un banco en los comercios elegidos del Gran Mendoza.

Uso: python3 scripts/promos.py [salida.json]
Fuentes: mapa público de MODO (map-handler.playdigital.com.ar) y el detalle de cada promo
(www.modo.com.ar/promos/api/rewards/v2/benefit/<slug>). Marca si la promo acepta débito.
"""
import datetime, json, sys, urllib.parse, urllib.request

MAP = "https://map-handler.playdigital.com.ar"
BENEFIT = "https://www.modo.com.ar/promos/api/rewards/v2/benefit/"
ZONA = "-69.00,-32.80,-68.55,-33.15"  # Gran Mendoza
BANCO = "Galicia"
COMERCIOS = {  # búsqueda -> nombre para mostrar
    "changomas": "Changomás", "vea": "Vea", "frioteka": "Frioteka", "benedetti": "Granja Benedetti",
    "ypf": "YPF", "atomo": "Átomo", "makro": "Makro", "carrefour": "Carrefour", "coto": "Coto",
    "diarco": "Diarco", "maxiconsumo": "Maxiconsumo",
}
DIAS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
HABITUALES = ["Changomás", "Vea", "Frioteka", "Granja Benedetti", "YPF"]  # se avisa si no tienen promo
UA = {"User-Agent": "Mozilla/5.0 (promos personales)"}
CERCA = ["MAIPU", "MAIPÚ", "BELTRAN", "CRUZ DE PIEDRA", "LUZURIAGA", "GUTIERREZ", "COQUIMBITO", "RUSSELL", "RODEO DEL MEDIO", "SAN ROQUE"]  # se listan primero
DIAS_ES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return json.load(r)


def main():
    salida = sys.argv[1] if len(sys.argv) > 1 else "promos.json"
    salida_ics = sys.argv[2] if len(sys.argv) > 2 else "promos.ics"
    bancos = get(f"{MAP}/banks?source=web_modo")["results"]
    bid = next(b["id"] for b in bancos if b["name"].lower() == BANCO.lower())
    hoy = datetime.date.today().isoformat()
    detalle, promos = {}, []
    for busqueda, nombre in COMERCIOS.items():
        url = f"{MAP}/stores?zone={ZONA}&limit=41&text_search={urllib.parse.quote(busqueda)}&source=web_modo"
        tiendas = [t for t in get(url)["stores"] if busqueda.replace("mas", "") in (t.get("name", "") + t.get("business_name", "")).lower().replace("á", "a").replace("ó", "o")] or get(url)["stores"]
        slugs = {p["slug"] for t in tiendas for p in t["applications"].get("promotions", [])}
        for slug in sorted(slugs):
            if slug not in detalle:
                try:
                    detalle[slug] = get(BENEFIT + slug)
                except Exception as e:  # promo vencida o caída
                    print(f"  {slug}: {e}", file=sys.stderr)
                    continue
            d = detalle[slug]
            sch = d["conditions"]["schedule"]
            if sch.get("stop_date", "9999") < hoy:
                continue
            for o in d["offers"]:
                if bid not in o["requirements"].get("banks", {}).get("list", []):
                    continue
                cb = o["outcomes"].get("cashback", {})
                if not cb.get("amount"):
                    continue
                cap = (o.get("limits") or {}).get("period_cap") or {}
                locales = []
                vistos = set()
                for t in tiendas:
                    clave = (t.get("address") or "").upper().replace(" ", "")
                    if clave in vistos:
                        continue
                    if slug in {p["slug"] for p in t["applications"].get("promotions", [])}:
                        vistos.add(clave)
                        loc = t.get("location") or {}
                        locales.append({"direccion": t.get("address"), "zona": t.get("district"),
                                        "lat": loc.get("lat") or t.get("lat"), "lng": loc.get("lng") or t.get("lng")})
                promos.append({
                    "slug": slug, "comercio": nombre, "titulo": d.get("publication_description") or d["name"],
                    "porcentaje": cb["amount"], "dias": [DIAS.index(x) + 1 for x in sch.get("days_of_week", []) if x in DIAS],
                    "desde": sch["start_date"], "hasta": sch["stop_date"],
                    "tope": cap.get("amount_by_period") or None, "topePor": cap.get("reset_by"),
                    "minimo": o["requirements"].get("amount_range", {}).get("min") or None,
                    "debito": bool(d.get("debit_list")), "credito": bool(d.get("credit_list")),
                    "url": f"https://www.modo.com.ar/promos/{slug}",
                    "locales": sorted(locales, key=lambda x: (not any(c in (x["zona"] or "").upper() for c in CERCA), x["zona"] or "", x["direccion"] or ""))[:15],
                })
                break
    promos.sort(key=lambda p: (min(p["dias"] or [8]), p["comercio"]))
    con_promo = {p["comercio"] for p in promos}
    sin_promo = [c for c in HABITUALES if c not in con_promo]
    with open(salida, "w", encoding="utf-8") as f:
        json.dump({"banco": BANCO, "actualizado": hoy, "fuente": "Mapa de promos de MODO", "sinPromo": sin_promo, "promos": promos}, f, ensure_ascii=False, indent=1)
    with open(salida_ics, "w", encoding="utf-8", newline="") as f:
        f.write(calendario(promos))
    print(f"{len(promos)} promos -> {salida}, {salida_ics}")


def pesos(n):
    return "$" + f"{round(n):,}".replace(",", ".")


def esc(t):
    return str(t).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def plegar(linea):
    # RFC 5545: líneas de hasta 75 bytes, las siguientes empiezan con un espacio.
    b, out = linea.encode("utf-8"), []
    while len(b) > 74:
        corte = 74
        while (b[corte] & 0xC0) == 0x80:
            corte -= 1
        out.append(b[:corte].decode("utf-8"))
        b = b" " + b[corte:]
    out.append(b.decode("utf-8"))
    return "\r\n".join(out)


def calendario(promos):
    """Un evento semanal por promo y día, a las 9 de la mañana de Mendoza (12 UTC), con aviso la noche anterior y a la mañana."""
    ahora = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lineas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mis-gastos//promos//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
              "X-WR-CALNAME:Promos " + BANCO + " con MODO"]
    for p in promos:
        desde, hasta = datetime.date.fromisoformat(p["desde"]), datetime.date.fromisoformat(p["hasta"])
        for dia in p["dias"]:
            primero = desde + datetime.timedelta(days=(dia - 1 - desde.weekday()) % 7)
            if primero > hasta:
                continue
            ideal = p["tope"] * 100 / p["porcentaje"] if p["tope"] else None
            detalle = [f"{p['porcentaje']}% de reintegro pagando con MODO ({BANCO}).",
                       "Acepta débito." if p["debito"] else "Solo crédito."]
            if p["tope"]:
                por = {"month": "por mes", "week": "por semana", "day": "por día"}.get(p["topePor"], "")
                detalle.append(f"Tope {pesos(p['tope'])} {por}: para aprovecharlo entero, comprá hasta {pesos(ideal)}.")
            if p["minimo"]:
                detalle.append(f"Compra mínima {pesos(p['minimo'])}.")
            locs = [f"{l['direccion'].title()} ({(l['zona'] or '').title()})" for l in p["locales"][:4] if l.get("direccion")]
            if locs:
                detalle.append("Dónde: " + "; ".join(locs) + ".")
            detalle.append(f"Vale hasta el {hasta.day}/{hasta.month}. {p['url']}")
            lineas += ["BEGIN:VEVENT", f"UID:{p['slug']}-{dia}@mis-gastos", f"DTSTAMP:{ahora}",
                       f"DTSTART:{primero:%Y%m%d}T120000Z", f"DTEND:{primero:%Y%m%d}T123000Z",
                       f"RRULE:FREQ=WEEKLY;UNTIL={hasta:%Y%m%d}T235959Z",
                       "SUMMARY:" + esc(f"{p['porcentaje']}% en {p['comercio']} con MODO"),
                       "DESCRIPTION:" + esc("\n".join(detalle)),
                       "LOCATION:" + esc(locs[0] if locs else p["comercio"]), f"URL:{p['url']}", "TRANSP:TRANSPARENT",
                       "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT13H", "DESCRIPTION:" + esc(f"Mañana {p['porcentaje']}% en {p['comercio']}"), "END:VALARM",
                       "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0S", "DESCRIPTION:" + esc(f"Hoy {p['porcentaje']}% en {p['comercio']}"), "END:VALARM",
                       "END:VEVENT"]
    lineas.append("END:VCALENDAR")
    return "\r\n".join(plegar(l) for l in lineas) + "\r\n"


if __name__ == "__main__":
    main()
