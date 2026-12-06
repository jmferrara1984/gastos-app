(() => {
  'use strict';

  // ---------- utilidades ----------
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const peso = (n) => (n < 0 ? '−$' : '$') + Math.round(Math.abs(Number(n) || 0)).toLocaleString('es-AR');
  const hoyISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dn = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const isoDe = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const fechaCorta = (iso) => { const [, m, d] = String(iso).slice(0, 10).split('-'); return `${Number(d)}/${Number(m)}`; };
  const parseMonto = (s) => {
    const t = String(s ?? '').trim().replace(/\$|\s/g, '');
    if (!t) return NaN;
    if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'));
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
    return Number(t);
  };
  const montoTxt = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 }));
  const ICON = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + name); s.append(u); return s; };

  let toastTimer;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600); }
  function mostrar(id, txt) { const p = $(id); if (!p) return; p.textContent = txt || ''; p.hidden = !txt; }
  function setSync(estado, txt) { const s = $('sync'); s.className = 'sync ' + estado; s.textContent = txt; }

  // ---------- conexión ----------
  // La conexión llega una sola vez por link (#conectar=<base64url {u,k}>) y queda guardada en este navegador.
  // También se puede pegar el link en la pantalla de ingreso (en iPhone la app instalada no comparte datos con Safari).
  function guardarConexion(texto) {
    const m = String(texto).match(/#conectar=([A-Za-z0-9_-]+)(?:&plan=([A-Za-z0-9_-]+))?/);
    if (!m) return null;
    const c = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.u) && c.k)) return null;
    localStorage.setItem('mg-conexion', JSON.stringify({ supabaseUrl: c.u, supabaseKey: c.k }));
    return { plan: m[2] || null };
  }
  (function leerConexionDelLink() {
    const m = location.hash.match(/^#conectar=([A-Za-z0-9_-]+)(?:&plan=([A-Za-z0-9_-]+))?/);
    if (!m) return;
    const siguiente = m[2] ? '#plan=' + m[2] : '#hoy';
    try {
      const c = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.u) && c.k) localStorage.setItem('mg-conexion', JSON.stringify({ supabaseUrl: c.u, supabaseKey: c.k }));
    } catch { /* link roto */ }
    history.replaceState(null, '', location.pathname + siguiente);
  })();
  let guardada = {};
  try { guardada = JSON.parse(localStorage.getItem('mg-conexion') || '{}'); } catch { /* nada */ }
  const CFG = (window.GASTOS_CONFIG && window.GASTOS_CONFIG.supabaseUrl) ? window.GASTOS_CONFIG : guardada;
  const conectado = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase);
  const sb = conectado ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, experimental: { passkey: true } } }) : null;

  const S = { user: null, plan: null, gastos: [], ingresos: [], pagos: [], tareas: [], promos: null, noraAntes: { gastos: [], ingresos: [] } };

  // Plata de Nora: el alquiler de mamá entra como ingreso "Nora" y lo que se paga para ella va en la categoría "nora".
  // Es un presupuesto aparte: no suma a tus ingresos ni descuenta de tu presupuesto del mes, y el saldo pasa de un ciclo al otro.
  const NORA = { clave: 'nora', concepto: 'Nora' };
  const esNora = (g) => g.categoria === NORA.clave;
  const esIngresoNora = (r) => r.concepto === NORA.concepto;
  const RESUMEN = 'Resumen';
  const esResumen = (g) => g.medio === RESUMEN;
  // Cada usuario ve solo lo suyo. Lo de Nora y los pagos de mamá son de Juan: aparecen si el plan los pide
  // (nora: true, tareasMama: [...]) o si ya hay movimientos de Nora. Un usuario nuevo no los ve.
  const usaNora = () => !!(S.plan && S.plan.datos.nora) || S.noraAntes.gastos.length > 0 || S.noraAntes.ingresos.length > 0
    || S.ingresos.some(esIngresoNora) || S.gastos.some(esNora);
  const tareasDelPlan = () => (S.plan && Array.isArray(S.plan.datos.tareasMama) ? S.plan.datos.tareasMama : []);
  const cacheKey = () => 'mg-cache-' + (S.user ? S.user.id : 'x');
  function guardarCache() { try { localStorage.setItem(cacheKey(), JSON.stringify({ plan: S.plan, gastos: S.gastos, ingresos: S.ingresos, pagos: S.pagos, tareas: S.tareas, noraAntes: S.noraAntes })); } catch { /* sin almacenamiento */ } }
  function leerCache() { try { const c = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); if (c) Object.assign(S, c); } catch { /* nada */ } }

  async function cargarTodo() {
    setSync('cargando', 'Actualizando');
    try {
      const { data: planes, error: e1 } = await sb.from('planes').select('id, datos, creado').eq('activo', true).order('creado', { ascending: false }).limit(1);
      if (e1) throw e1;
      S.plan = planes && planes[0] ? planes[0] : null;
      if (S.plan) {
        const [g, i, p] = await Promise.all([
          sb.from('gastos').select('id, fecha, categoria, monto, medio, detalle, creado').eq('plan_id', S.plan.id).order('fecha', { ascending: false }).order('creado', { ascending: false }),
          sb.from('ingresos').select('id, fecha, concepto, monto, creado').eq('plan_id', S.plan.id).order('fecha', { ascending: false }),
          sb.from('pagos_fijos').select('clave, monto, fecha').eq('plan_id', S.plan.id),
        ]);
        for (const r of [g, i, p]) if (r.error) throw r.error;
        S.gastos = g.data; S.ingresos = i.data; S.pagos = p.data;
      } else { S.gastos = []; S.ingresos = []; S.pagos = []; }
      // Lo de Nora de ciclos anteriores, para que el saldo siga de un mes al otro.
      const otroPlan = (q) => (S.plan ? q.neq('plan_id', S.plan.id) : q);
      const [ng, ni] = await Promise.all([
        otroPlan(sb.from('gastos').select('id, fecha, categoria, monto, medio, detalle, creado').eq('categoria', NORA.clave)),
        otroPlan(sb.from('ingresos').select('id, fecha, concepto, monto, creado').eq('concepto', NORA.concepto)),
      ]);
      for (const r of [ng, ni]) if (r.error) throw r.error;
      S.noraAntes = { gastos: ng.data, ingresos: ni.data };
      const t = await sb.from('tareas').select('mes, clave, hecho_el').eq('mes', mesActual());
      if (t.error) throw t.error;
      S.tareas = t.data;
      guardarCache();
      setSync('', 'Al día');
    } catch (err) {
      console.warn(err);
      setSync('offline', navigator.onLine ? 'Sin conexión con la base' : 'Sin internet');
    }
    render();
  }

  // ---------- cálculos ----------
  function calcular() {
    const P = S.plan && S.plan.datos;
    if (!P) return null;
    const totalDias = dn(P.cierre) - dn(P.inicio) + 1;
    const hoy = hoyISO();
    const dias = Math.min(totalDias, Math.max(0, dn(hoy) - dn(P.inicio) + 1));
    const frac = totalDias > 0 ? dias / totalDias : 1;
    const nSem = Math.ceil(totalDias / 7);
    const semanaDe = (iso) => Math.min(nSem - 1, Math.max(0, Math.floor((dn(iso) - dn(P.inicio)) / 7)));
    const semEmpezadas = dias > 0 ? semanaDe(hoy) + 1 : 0;
    const enCiclo = S.gastos.filter((g) => g.fecha >= P.inicio);
    const esVisa = (g) => g.medio === 'Visa';
    // Lo importado del PDF del resumen es para mirar en qué se fue la tarjeta: no cuenta en el presupuesto ni en el margen.
    const gastosCiclo = enCiclo.filter((g) => !esVisa(g) && !esNora(g) && !esResumen(g)); // el presupuesto del mes se paga con débito, MODO o efectivo; lo de Nora va aparte
    const visaGastado = enCiclo.filter(esVisa).reduce((s, g) => s + Number(g.monto), 0);
    const tope = Number(P.topeSuperSemana) || 0;

    const cats = (P.categorias || []).filter((c) => c.clave !== NORA.clave).map((c) => {
      const presupuesto = Number(c.presupuesto) || 0;
      const gastado = gastosCiclo.filter((g) => g.categoria === c.clave).reduce((s, g) => s + Number(g.monto), 0);
      const esperado = c.clave === 'super' && tope ? Math.min(presupuesto, semEmpezadas * tope) : presupuesto * frac;
      // Una categoría sin presupuesto (por ejemplo, recién creada) suma al gasto del mes pero no se marca como pasada.
      const estado = !presupuesto ? 'ok' : gastado > presupuesto ? 'excedido' : (gastado > esperado + presupuesto * 0.15 ? 'atento' : 'ok');
      return { ...c, presupuesto, gastado, esperado, restante: presupuesto - gastado, estado };
    });
    const presupuestoVar = cats.reduce((s, c) => s + c.presupuesto, 0);
    const gastadoVar = cats.reduce((s, c) => s + c.gastado, 0);
    // La Visa queda solo para cuotas: su resguardo cubre lo que ya entró, las cuotas, los débitos automáticos y lo nuevo en cuotas.
    const comprometido = (Number(P.yaEntro) || 0) + (Number(P.cuotas) || 0) + (Number(P.serviciosTarjeta) || 0);
    const margenVisa = (Number(P.resguardo) || 0) - comprometido - visaGastado;
    const disponible = presupuestoVar - gastadoVar;
    const diasRest = Math.max(1, totalDias - dias + 1);
    // Cupo diario: lo disponible al empezar el día, repartido entre los días que quedan (hoy incluido).
    // Lo que no se gasta hoy queda en el disponible y mañana se reparte entre los días restantes.
    const gastadoHoy = gastosCiclo.filter((g) => g.fecha === hoy).reduce((s, g) => s + Number(g.monto), 0);
    const cuotaHoy = Math.max(0, (presupuestoVar - (gastadoVar - gastadoHoy)) / diasRest);
    const restaHoy = cuotaHoy - gastadoHoy;
    const proyeccion = dias >= 7 ? gastadoVar / dias * totalDias : null;

    const semanas = Array.from({ length: nSem }, (_, i) => {
      const desde = dn(P.inicio) + i * 7, hasta = Math.min(desde + 6, dn(P.cierre));
      const gastado = gastosCiclo.filter((g) => g.categoria === 'super' && semanaDe(g.fecha) === i).reduce((s, g) => s + Number(g.monto), 0);
      return { i, desde: isoDe(desde), hasta: isoDe(hasta), gastado };
    });

    const suma = (rows) => rows.reduce((s, r) => s + Number(r.monto), 0);
    const sueldoCargado = suma(S.ingresos.filter((r) => r.concepto === 'Sueldo'));
    const sueldo = sueldoCargado > 0 ? sueldoCargado : (Number(P.sueldoEsperado) || 0);
    const sac = suma(S.ingresos.filter((r) => r.concepto === 'SAC'));
    const reintCobrado = suma(S.ingresos.filter((r) => r.concepto === 'Reintegro'));
    // Todo lo que no es sueldo, aguinaldo, reintegro ni Nora: "Otro" y los ingresos que creó cada usuario.
    const otrosRows = S.ingresos.filter((r) => !['Sueldo', 'SAC', 'Reintegro'].includes(r.concepto) && !esIngresoNora(r));
    const otros = suma(otrosRows);
    const otrosPorConcepto = [...new Set(otrosRows.map((r) => r.concepto))].map((c) => ({ concepto: c, monto: suma(otrosRows.filter((r) => r.concepto === c)) }));
    const reintEsperado = Number(P.reintegro && P.reintegro.monto) || 0;
    const fijos = (P.fijos || []).map((f) => { const pago = S.pagos.find((x) => x.clave === f.clave); return { ...f, previsto: Number(f.monto) || 0, pago, monto: pago ? Number(pago.monto) : Number(f.monto) || 0 }; });
    const fijosTotal = fijos.reduce((s, f) => s + f.monto, 0);
    const fijosPend = fijos.filter((f) => !f.pago).reduce((s, f) => s + f.monto, 0);

    return { P, totalDias, dias, diasRest, cats, presupuestoVar, gastadoVar, comprometido, visaGastado, margenVisa, disponible, porDia: disponible / diasRest, cuotaHoy, gastadoHoy, restaHoy, porDiaManana: diasRest > 1 ? Math.max(0, disponible) / (diasRest - 1) : 0, proyeccion, semanas, tope,
      sueldo, sueldoCargado, sac, reintCobrado, reintEsperado, reintPend: Math.max(0, reintEsperado - reintCobrado), otros, otrosPorConcepto, fijos, fijosTotal, fijosPend,
      libre: sueldo + sac + reintCobrado + otros - fijosTotal, nora: calcularNora() };
  }

  function calcularNora() {
    const ingresos = S.ingresos.filter(esIngresoNora).concat(S.noraAntes.ingresos);
    const gastos = S.gastos.filter(esNora).concat(S.noraAntes.gastos);
    const entro = ingresos.reduce((s, r) => s + Number(r.monto), 0);
    const gastado = gastos.reduce((s, g) => s + Number(g.monto), 0);
    const movs = [...ingresos.map((r) => ({ r, tipo: 'ingreso' })), ...gastos.map((r) => ({ r, tipo: 'gasto' }))]
      .sort((a, b) => b.r.fecha.localeCompare(a.r.fecha) || String(b.r.creado).localeCompare(String(a.r.creado)));
    return { entro, gastado, saldo: entro - gastado, movs, hay: movs.length > 0 };
  }

  // ---------- render ----------
  const catNombre = (clave) => { const c = S.plan && S.plan.datos.categorias.find((x) => x.clave === clave); return c ? c.nombre : clave; };
  const textoEstado = { atento: 'Por encima del ritmo', excedido: 'Pasado' };

  function filaMov(r, tipo) {
    const li = el('li', 'mov');
    const ini = tipo === 'ingreso' ? '+' : (catNombre(r.categoria) || '?').slice(0, 1).toUpperCase();
    li.append(el('span', 'mov-ico', ini));
    const det = el('div', 'mov-det');
    if (tipo === 'ingreso') {
      const nombre = r.concepto === 'SAC' ? 'Aguinaldo (SAC)' : esIngresoNora(r) ? 'Alquiler de Nora' : r.concepto === 'Reintegro' ? ((S.plan && S.plan.datos.reintegro && S.plan.datos.reintegro.nombre) || 'Reintegro') : r.concepto;
      det.append(el('p', null, nombre), el('p', 'sec', fechaCorta(r.fecha)));
    } else {
      det.append(el('p', null, r.detalle || catNombre(r.categoria)), el('p', 'sec', [fechaCorta(r.fecha), catNombre(r.categoria), r.medio].filter(Boolean).join(' · ')));
    }
    li.append(det, el('span', 'mov-monto num' + (tipo === 'ingreso' ? ' ingreso' : ''), (tipo === 'ingreso' ? '+' : '') + peso(r.monto)));
    if (tipo === 'ingreso') { li.append(botonBorrar('ingresos', r.id, det.firstChild.textContent)); return li; }
    // Tocar un gasto lo abre para editarlo o eliminarlo.
    li.classList.add('mov-tap');
    const b = el('button', 'icon-btn'); b.type = 'button'; b.setAttribute('aria-label', 'Editar o eliminar ' + det.firstChild.textContent); b.append(ICON('lapiz'));
    li.append(b);
    li.addEventListener('click', () => editarGasto(r.id));
    return li;
  }

  function botonBorrar(tabla, id, label) {
    const b = el('button', 'icon-btn'); b.type = 'button'; b.setAttribute('aria-label', 'Borrar ' + label); b.append(ICON('x'));
    let armado = false, t;
    b.addEventListener('click', async () => {
      if (!armado) { armado = true; b.classList.add('armado'); b.setAttribute('aria-label', 'Tocá de nuevo para borrar ' + label); t = setTimeout(() => { armado = false; b.classList.remove('armado'); }, 3500); return; }
      clearTimeout(t); b.disabled = true;
      const { error } = await sb.from(tabla).delete().eq('id', id);
      if (error) { toast('No se pudo borrar. Revisá la conexión.'); b.disabled = false; return; }
      S[tabla] = S[tabla].filter((x) => x.id !== id); S.noraAntes[tabla] = S.noraAntes[tabla].filter((x) => x.id !== id); guardarCache(); render(); toast('Borrado');
    });
    return b;
  }

  function render() {
    const C = calcular();
    const tienePlan = !!C;
    $('hoy-vacio').hidden = tienePlan;
    $('hoy-lleno').hidden = !tienePlan;
    $('ciclo').textContent = tienePlan ? `${C.P.nombre || 'Ciclo'} · del ${fechaCorta(C.P.inicio)} al ${fechaCorta(C.P.cierre)}` : 'Sin plan cargado';
    renderPlanForm();
    renderCategoriasForm();
    renderTareas();
    renderExtras();
    renderPromos();
    if (!tienePlan) { ['ultimos', 'todos', 'ingresos', 'fijos', 'nora-lineas', 'nora-movs'].forEach((id) => $(id).replaceChildren()); return; }

    // Hoy
    $('disponible').textContent = peso(C.disponible);
    $('disponible').classList.toggle('neg', C.disponible < 0);
    $('hoy-label').textContent = C.restaHoy >= 0 ? 'Hoy podés gastar' : 'Hoy te pasaste';
    $('hoy-resta').textContent = peso(Math.abs(C.restaHoy));
    $('hoy-resta').classList.toggle('neg', C.restaHoy < 0);
    const resto = C.diasRest - 1;
    $('hoy-sub').textContent = resto < 1 ? 'Es el último día del ciclo.'
      : C.restaHoy >= 0
        ? `Cupo de hoy ${peso(C.cuotaHoy)}${C.gastadoHoy ? `, gastaste ${peso(C.gastadoHoy)}` : ''}. Lo que no uses se reparte en los ${resto} días que quedan: desde mañana, ${peso(C.porDiaManana)} por día.`
        : `Te pasaste ${peso(-C.restaHoy)} del cupo de hoy (${peso(C.cuotaHoy)}). Se descuenta de los ${resto} días que quedan: desde mañana, ${peso(C.porDiaManana)} por día.`;
    $('saldo-label').textContent = `Te queda para gastar hasta el ${fechaCorta(C.P.cierre)}`;
    const usado = Math.max(0, Math.min(1, C.gastadoVar / (C.presupuestoVar || 1)));
    $('barra-resguardo-fill').style.width = (usado * 100).toFixed(1) + '%';
    $('barra-resguardo').setAttribute('aria-label', `Usaste el ${Math.round(usado * 100)}% del presupuesto del mes`);
    $('usado-txt').textContent = `Usado ${Math.round(usado * 100)}%`;
    $('resguardo-txt').textContent = `Presupuesto ${peso(C.presupuestoVar)}`;
    const mv = el('div', 'linea');
    const mvMonto = el('span', 'num ' + (C.margenVisa < 0 ? 'neg' : ''), peso(C.margenVisa));
    const mvTxt = el('span'); mvTxt.append('Margen en la Visa ', el('span', 'sec', '(solo cuotas)'));
    mv.append(mvTxt, mvMonto);
    const lineasMini = [mv];
    if (C.nora.hay && usaNora()) {
      const nv = el('a', 'linea linea-link'); nv.href = '#cuenta';
      const nvTxt = el('span'); nvTxt.append('Plata de Nora ', el('span', 'sec', '(aparte)'));
      nv.append(nvTxt, el('span', 'num ' + (C.nora.saldo < 0 ? 'neg' : ''), peso(C.nora.saldo)));
      lineasMini.push(nv);
    }
    $('tarjeta-mini').replaceChildren(...lineasMini);

    const malas = C.cats.filter((c) => c.estado !== 'ok');
    const aviso = $('aviso');
    let msg = '';
    if (C.disponible < 0) { msg = `Te pasaste del presupuesto del mes por ${peso(-C.disponible)}. Eso sale de la caja de ahorro.`; aviso.className = 'aviso bad'; }
    else if (C.margenVisa < 0) { msg = `Lo que va a la Visa supera el resguardo por ${peso(-C.margenVisa)}. Evitá sumar cuotas hasta el ${fechaCorta(C.P.cierre)}.`; aviso.className = 'aviso warn'; }
    else if (malas.length) { msg = 'Ojo con ' + malas.map((c) => `${c.nombre.toLowerCase()} (${Math.round(c.gastado / c.presupuesto * 100)}% usado)`).join(' y ') + '.'; aviso.className = 'aviso warn'; }
    else if (C.proyeccion != null) { const d = C.presupuestoVar - C.proyeccion; msg = d >= 0 ? `A este ritmo cerrás ${peso(d)} por debajo del presupuesto.` : `A este ritmo cerrás ${peso(-d)} por encima del presupuesto.`; aviso.className = 'aviso' + (d < 0 ? ' warn' : ''); }
    else if (C.reintPend > 0) { msg = `Te deben ${peso(C.reintPend)} de ${(C.P.reintegro && C.P.reintegro.nombre) || 'reintegros'}. Cargalo en Cuenta cuando lo cobres.`; aviso.className = 'aviso'; }
    $('aviso-txt').textContent = msg; aviso.hidden = !msg;

    $('cats').replaceChildren(...C.cats.filter((c) => c.presupuesto > 0 || c.gastado > 0).map((c) => {
      const li = el('li', 'cat ' + c.estado);
      const top = el('div', 'cat-top');
      const nom = el('span', 'cat-nombre', c.nombre);
      if (c.estado !== 'ok') nom.append(el('span', 'estado ' + c.estado, textoEstado[c.estado]));
      const nums = el('span', 'cat-nums');
      const b = el('b', 'num', peso(c.gastado));
      if (!c.presupuesto) nums.append(b, ' · sin presupuesto');
      else nums.append(b, ` de ${peso(c.presupuesto)} · ` + (c.restante >= 0 ? `quedan ${peso(c.restante)}` : `pasado por ${peso(-c.restante)}`));
      top.append(nom, nums);
      const barra = el('div', 'barra'); barra.setAttribute('role', 'img'); barra.setAttribute('aria-label', `${c.nombre}: ${Math.round(c.gastado / (c.presupuesto || 1) * 100)}% usado`);
      const fill = el('div', 'barra-fill'); fill.style.width = Math.min(100, c.gastado / (c.presupuesto || 1) * 100) + '%';
      const ritmo = el('div', 'ritmo'); ritmo.style.left = Math.min(100, c.esperado / (c.presupuesto || 1) * 100) + '%';
      barra.append(fill, ritmo);
      li.append(top, barra);
      return li;
    }));

    const ult = S.gastos.slice(0, 5);
    $('ultimos').replaceChildren(...(ult.length ? ult.map((g) => filaMov(g, 'gasto')) : [el('li', 'vacio', 'Todavía no cargaste gastos. Tocá Cargar abajo para sumar el primero.')]));

    // Mes
    $('super-tope-txt').textContent = C.tope ? `Tope ${peso(C.tope)} por semana` : '';
    const max = Math.max(C.tope * 1.25, ...C.semanas.map((w) => w.gastado), 1);
    const hoy = hoyISO();
    const sem = $('semanas'); sem.style.setProperty('--n', C.semanas.length);
    sem.setAttribute('aria-label', 'Súper por semana: ' + C.semanas.map((w) => `${fechaCorta(w.desde)} ${peso(w.gastado)}`).join(', '));
    sem.replaceChildren(...C.semanas.map((w) => {
      const d = el('div', 'semana' + (w.gastado > C.tope && C.tope ? ' pasada' : '') + (hoy >= w.desde && hoy <= w.hasta ? ' actual' : ''));
      const col = el('div', 'semana-col');
      const f = el('div', 'semana-fill'); f.style.height = (w.gastado / max * 100) + '%';
      col.append(f);
      if (C.tope) { const t = el('div', 'semana-tope'); t.style.bottom = (C.tope / max * 100) + '%'; col.append(t); }
      d.append(el('b', 'num', peso(w.gastado)), col, el('span', 'sec', `${fechaCorta(w.desde)} al ${fechaCorta(w.hasta)}`));
      return d;
    }));
    const linea = (a, b, cls) => { const d = el('div', 'linea' + (cls ? ' ' + cls : '')); d.append(el('span', null, a), el('span', 'num', b)); return d; };
    $('resumen-lineas').replaceChildren(
      linea('Presupuesto del mes', peso(C.presupuestoVar)),
      linea('Gastado', '−' + peso(C.gastadoVar)),
      linea('Te queda', peso(C.disponible), 'total'),
    );
    $('visa-vence').textContent = C.P.vence ? `Vence el ${fechaCorta(C.P.vence)}` : '';
    const margen = linea('Margen', peso(C.margenVisa), 'total'); if (C.margenVisa < 0) margen.lastChild.classList.add('neg');
    $('visa-lineas').replaceChildren(
      linea('Resguardo para la Visa', peso(C.P.resguardo)),
      linea('Ya entró', '−' + peso(C.P.yaEntro || 0)),
      linea('Cuotas anteriores', '−' + peso(C.P.cuotas || 0)),
      ...(C.P.serviciosTarjeta ? [linea('Débitos automáticos', '−' + peso(C.P.serviciosTarjeta))] : []),
      linea('Compras nuevas en cuotas', '−' + peso(C.visaGastado)),
      margen,
    );
    renderResumenCats();
    $('movs-count').textContent = S.gastos.length ? `${S.gastos.length} en total` : '';
    $('todos').replaceChildren(...(S.gastos.length ? S.gastos.map((g) => filaMov(g, 'gasto')) : [el('li', 'vacio', 'Sin gastos cargados en este ciclo.')]));

    // Cuenta
    const l = (a, b, cls) => linea(a, b, cls);
    const libre = l('Libre después de los fijos', peso(C.libre), 'total');
    libre.lastChild.classList.add(C.libre < 0 ? 'neg' : 'pos');
    $('flujo').replaceChildren(
      l(C.sueldoCargado > 0 ? 'Sueldo cobrado' : 'Sueldo esperado', peso(C.sueldo)),
      l('Aguinaldo (SAC)', C.sac ? peso(C.sac) : 'sin cargar'),
      ...(C.reintEsperado ? [l(`${(C.P.reintegro && C.P.reintegro.nombre) || 'Reintegro'} cobrado`, `${peso(C.reintCobrado)} de ${peso(C.reintEsperado)}`)] : []),
      ...C.otrosPorConcepto.map((o) => l(o.concepto === 'Otro' ? 'Otros ingresos' : o.concepto, peso(o.monto))),
      l('Pagos fijos', '−' + peso(C.fijosTotal)),
      libre,
    );
    $('fijos').replaceChildren(...(C.fijos.length ? C.fijos.map(filaFijo) : [el('li', 'vacio', 'No hay pagos fijos en el plan.')]));
    const propios = S.ingresos.filter((r) => !esIngresoNora(r));
    $('ingresos').replaceChildren(...(propios.length ? propios.map((r) => filaMov(r, 'ingreso')) : [el('li', 'vacio', 'Cuando cobres el sueldo o el aguinaldo, cargalo acá.')]));

    // Plata de Nora
    const N = C.nora;
    const saldo = l('Disponible para Nora', peso(N.saldo), 'total');
    saldo.lastChild.classList.add(N.saldo < 0 ? 'neg' : 'pos');
    $('nora-lineas').replaceChildren(l('Entró (alquiler)', peso(N.entro)), l('Gastado en cosas de Nora', '−' + peso(N.gastado)), saldo);
    $('nora-movs').replaceChildren(...(N.hay ? N.movs.map((m) => filaMov(m.r, m.tipo)) : [el('li', 'vacio', 'Cargá el alquiler como ingreso "Alquiler de Nora" y sus compras con la categoría Nora.')]));
  }

  function filaFijo(f) {
    const li = el('li', 'fijo');
    const top = el('div', 'fijo-top');
    const izq = el('div'); izq.append(el('p', null, f.nombre)); if (f.nota) izq.append(el('p', 'sec', f.nota));
    const der = el('div'); der.style.textAlign = 'right';
    der.append(el('p', 'num', peso(f.monto)));
    if (f.pago) { const s = el('span', 'pagado'); s.append(ICON('check'), `Pagado el ${fechaCorta(f.pago.fecha)}`); der.append(s); }
    top.append(izq, der);
    li.append(top);
    const acc = el('div', 'fijo-acc');
    if (!f.pago) {
      const inp = el('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.id = 'f-' + f.clave; inp.value = montoTxt(f.previsto); inp.setAttribute('aria-label', 'Monto pagado de ' + f.nombre);
      const b = el('button', 'btn', 'Marcar como pagado'); b.type = 'button';
      b.addEventListener('click', async () => {
        const monto = parseMonto(inp.value);
        if (!(monto > 0)) { inp.setAttribute('aria-invalid', 'true'); toast('Poné el monto que pagaste, por ejemplo 250.000,50'); return; }
        b.disabled = true;
        const row = { plan_id: S.plan.id, clave: f.clave, monto, fecha: hoyISO() };
        const { error } = await sb.from('pagos_fijos').upsert(row);
        if (error) { b.disabled = false; toast('No se guardó. Revisá la conexión.'); return; }
        S.pagos = S.pagos.filter((x) => x.clave !== f.clave).concat([row]); guardarCache(); render(); toast(`${f.nombre}: pagado`);
      });
      acc.append(inp, b);
    } else {
      const b = el('button', 'btn ghost', 'Desmarcar'); b.type = 'button';
      b.addEventListener('click', async () => {
        b.disabled = true;
        const { error } = await sb.from('pagos_fijos').delete().eq('plan_id', S.plan.id).eq('clave', f.clave);
        if (error) { b.disabled = false; toast('No se pudo desmarcar.'); return; }
        S.pagos = S.pagos.filter((x) => x.clave !== f.clave); guardarCache(); render();
      });
      acc.append(b);
    }
    li.append(acc);
    return li;
  }

  function renderCategoriasForm() {
    const cont = $('g-cats');
    const cats = (S.plan && S.plan.datos.categorias) || [];
    const actual = (cont.querySelector('input:checked') || {}).value;
    const legend = cont.querySelector('legend');
    cont.replaceChildren(legend, ...cats.map((c, i) => {
      const lab = el('label'); const inp = el('input'); inp.type = 'radio'; inp.name = 'categoria'; inp.value = c.clave;
      inp.checked = actual ? actual === c.clave : i === 0;
      lab.append(inp, el('span', null, c.nombre)); return lab;
    }), ...(S.plan ? [botonNuevaCat()] : []));
  }

  function botonNuevaCat() {
    const b = el('button', 'chip-nueva'); b.type = 'button'; b.id = 'g-nueva-abrir';
    b.append(ICON('mas'), 'Nueva');
    b.setAttribute('aria-expanded', String(!$('g-nueva-cat').hidden));
    b.addEventListener('click', () => { $('g-nueva-cat').hidden = false; b.setAttribute('aria-expanded', 'true'); $('g-nueva-nombre').focus(); });
    return b;
  }

  const claveDe = (nombre) => nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cat';
  async function crearCategoria(nombreCrudo) {
    const nombre = String(nombreCrudo || '').trim().replace(/\s+/g, ' ');
    if (!nombre) return { error: 'Escribí el nombre de la categoría.' };
    const cats = S.plan.datos.categorias || [];
    const igual = cats.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase());
    if (igual) return { clave: igual.clave, existia: true };
    let clave = claveDe(nombre), n = 2;
    while (cats.some((c) => c.clave === clave)) clave = claveDe(nombre) + '-' + n++;
    const datos = { ...S.plan.datos, categorias: [...cats, { clave, nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), presupuesto: 0 }] };
    const r = await sb.from('planes').update({ datos }).eq('id', S.plan.id).select('id, datos, creado').single();
    if (r.error) return { error: 'No se pudo crear. Revisá la conexión.' };
    S.plan = r.data; guardarCache();
    return { clave };
  }
  function cerrarNuevaCat() { $('g-nueva-cat').hidden = true; $('g-nueva-nombre').value = ''; const b = $('g-nueva-abrir'); if (b) b.setAttribute('aria-expanded', 'false'); }
  $('g-nueva-cancelar').addEventListener('click', () => { cerrarNuevaCat(); const b = $('g-nueva-abrir'); if (b) b.focus(); });
  $('g-nueva-nombre').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('g-nueva-ok').click(); } });
  $('g-nueva-ok').addEventListener('click', async () => {
    const btn = $('g-nueva-ok'); btn.disabled = true;
    const r = await crearCategoria($('g-nueva-nombre').value);
    btn.disabled = false;
    if (r.error) { toast(r.error); $('g-nueva-nombre').focus(); return; }
    cerrarNuevaCat(); planFormPintado = null; render();
    const inp = $('g-cats').querySelector(`input[value="${r.clave}"]`); if (inp) { inp.checked = true; inp.focus(); }
    toast(r.existia ? `${catNombre(r.clave)} ya existía: quedó elegida` : `Categoría ${catNombre(r.clave)} creada`);
  });

  // ---------- editar o eliminar un gasto ----------
  let editando = null;
  function editarGasto(id) {
    const g = S.gastos.find((x) => x.id === id);
    if (!g) return;
    editando = id;
    $('t-cargar').textContent = 'Editar gasto';
    $('g-editando').hidden = false;
    $('g-monto').value = montoTxt(g.monto);
    $('g-fecha').value = String(g.fecha).slice(0, 10);
    $('g-detalle').value = g.detalle || '';
    const cat = $('g-cats').querySelector(`input[value="${g.categoria}"]`); if (cat) cat.checked = true;
    const medio = document.querySelector(`#form-gasto input[name="medio"][value="${g.medio}"]`); if (medio) medio.checked = true;
    $('g-guardar').textContent = 'Guardar cambios';
    $('g-editar-acc').hidden = false;
    desarmarEliminar();
    mostrar('g-error', '');
    location.hash = '#editar';
  }
  function salirEdicion() {
    if (!editando) return;
    editando = null;
    $('t-cargar').textContent = 'Cargar un gasto';
    $('g-editando').hidden = true;
    $('g-monto').value = ''; $('g-detalle').value = ''; $('g-fecha').value = hoyISO();
    $('g-guardar').textContent = 'Guardar gasto';
    $('g-editar-acc').hidden = true;
    desarmarEliminar();
    mostrar('g-error', '');
  }
  let eliminarArmado = false, eliminarTimer;
  function desarmarEliminar() { eliminarArmado = false; clearTimeout(eliminarTimer); const b = $('g-eliminar'); b.classList.remove('armado'); b.textContent = 'Eliminar gasto'; b.disabled = false; }
  $('g-cancelar').addEventListener('click', () => { salirEdicion(); history.back(); });
  $('g-eliminar').addEventListener('click', async () => {
    const b = $('g-eliminar');
    if (!eliminarArmado) { eliminarArmado = true; b.classList.add('armado'); b.textContent = 'Tocá de nuevo para eliminar'; eliminarTimer = setTimeout(desarmarEliminar, 4000); return; }
    clearTimeout(eliminarTimer); b.disabled = true;
    const id = editando;
    const { error } = await sb.from('gastos').delete().eq('id', id);
    if (error) { desarmarEliminar(); mostrar('g-error', 'No se pudo eliminar. Revisá la conexión y probá de nuevo.'); return; }
    S.gastos = S.gastos.filter((x) => x.id !== id); guardarCache();
    salirEdicion(); render(); toast('Gasto eliminado');
    location.hash = '#hoy';
  });

  let planFormPintado = null;
  function renderPlanForm() {
    const P = S.plan && S.plan.datos;
    const id = S.plan ? S.plan.id + JSON.stringify(P) : 'vacio';
    if (planFormPintado === id || document.activeElement && $('form-plan').contains(document.activeElement)) return;
    planFormPintado = id;
    const D = P || { categorias: [{ clave: 'super', nombre: 'Súper' }, { clave: 'nafta', nombre: 'Nafta' }, { clave: 'delivery', nombre: 'Delivery' }, { clave: 'fiestas', nombre: 'Fiestas y regalos' }, { clave: 'varios', nombre: 'Varios' }], fijos: [{ clave: 'hipoteca', nombre: 'Hipoteca' }, { clave: 'alquiler', nombre: 'Alquiler' }, { clave: 'luz', nombre: 'Luz' }] };
    $('p-nombre').value = D.nombre || '';
    $('p-inicio').value = D.inicio || ''; $('p-cierre').value = D.cierre || ''; $('p-vence').value = D.vence || '';
    $('p-resguardo').value = montoTxt(D.resguardo); $('p-yaentro').value = montoTxt(D.yaEntro); $('p-cuotas').value = montoTxt(D.cuotas); $('p-servtarj').value = montoTxt(D.serviciosTarjeta); $('p-super').value = montoTxt(D.topeSuperSemana);
    $('p-sueldo').value = montoTxt(D.sueldoEsperado); $('p-reint').value = montoTxt(D.reintegro && D.reintegro.monto);
    $('p-cats').replaceChildren(...(D.categorias || []).map((c) => campoPlan(c, 'pc-')));
    $('p-fijos').replaceChildren(...(D.fijos || []).map((c) => campoPlan(c, 'pf-')));
  }
  function campoPlan(c, pref) {
    const lab = el('label', 'campo-quitar'); lab.htmlFor = pref + c.clave;
    const inp = el('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.id = pref + c.clave; inp.dataset.clave = c.clave; inp.dataset.nombre = c.nombre; if (c.nota) inp.dataset.nota = c.nota; inp.value = montoTxt(c.presupuesto ?? c.monto);
    const x = el('button', 'icon-btn'); x.type = 'button'; x.setAttribute('aria-label', 'Quitar ' + c.nombre); x.append(ICON('x'));
    x.addEventListener('click', (e) => {
      e.preventDefault();
      if (pref === 'pc-' && S.gastos.some((g) => g.categoria === c.clave && !esResumen(g))) { toast(`${c.nombre} tiene gastos en este ciclo: no se puede quitar.`); return; }
      lab.remove(); toast(`${c.nombre} se quita al tocar Guardar plan`);
    });
    lab.append(el('span', 'campo-label', c.nombre), inp, x);
    return lab;
  }
  function agregarCampo(inputId, contId, pref, tipo) {
    const nombre = $(inputId).value.trim().replace(/\s+/g, ' ');
    if (!nombre) { $(inputId).focus(); return; }
    const existentes = [...$(contId).querySelectorAll('input')];
    if (existentes.some((i) => i.dataset.nombre.toLowerCase() === nombre.toLowerCase())) { toast(`${nombre} ya está`); return; }
    let clave = claveDe(nombre), n = 2;
    while (existentes.some((i) => i.dataset.clave === clave)) clave = claveDe(nombre) + '-' + n++;
    const c = { clave, nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1) };
    c[tipo] = 0;
    const lab = campoPlan(c, pref);
    $(contId).append(lab); $(inputId).value = ''; lab.querySelector('input').focus();
  }
  $('p-cat-agregar').addEventListener('click', () => agregarCampo('p-cat-nueva', 'p-cats', 'pc-', 'presupuesto'));
  $('p-fijo-agregar').addEventListener('click', () => agregarCampo('p-fijo-nuevo', 'p-fijos', 'pf-', 'monto'));
  $('p-cat-nueva').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('p-cat-agregar').click(); } });
  $('p-fijo-nuevo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('p-fijo-agregar').click(); } });

  // ---------- pagos de mamá (solo un tilde por mes, sin montos) ----------
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const mesActual = () => hoyISO().slice(0, 7);
  function renderTareas() {
    const mes = mesActual();
    $('t-mama').textContent = `Pagos de mamá · ${MESES[Number(mes.slice(5)) - 1]}`;
    const lista = tareasDelPlan();
    $('tareas').replaceChildren(...lista.map((t) => {
      const hecha = S.tareas.find((x) => x.mes === mes && x.clave === t.clave);
      const li = el('li', 'tarea' + (hecha ? ' hecha' : ''));
      const lab = el('label');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!hecha;
      const txt = el('span', 'tarea-txt'); txt.append(el('span', null, t.nombre), el('span', 'sec', hecha ? `Pagado el ${fechaCorta(hecha.hecho_el)}` : 'Pendiente'));
      lab.append(cb, el('span', 'tilde', ''), txt);
      cb.addEventListener('change', async () => {
        cb.disabled = true;
        const r = cb.checked ? await sb.from('tareas').upsert({ mes, clave: t.clave, hecho_el: hoyISO() }).select('mes, clave, hecho_el').single()
          : await sb.from('tareas').delete().eq('mes', mes).eq('clave', t.clave);
        cb.disabled = false;
        if (r.error) { cb.checked = !cb.checked; toast('No se guardó. Revisá la conexión.'); return; }
        S.tareas = S.tareas.filter((x) => !(x.mes === mes && x.clave === t.clave)).concat(cb.checked ? [r.data || { mes, clave: t.clave, hecho_el: hoyISO() }] : []);
        guardarCache(); renderTareas(); if (cb.checked) toast(`${t.nombre}: pagado`);
      });
      li.append(lab);
      return li;
    }));
  }

  // Muestra u oculta lo que es solo de algunos usuarios (Nora, pagos de mamá).
  function renderExtras() {
    const nora = usaNora();
    $('s-nora').hidden = !nora;
    $('s-tareas').hidden = tareasDelPlan().length === 0;
    renderConceptos(nora);
  }

  // Conceptos de ingreso: los fijos más los que crea cada usuario (se guardan en el plan, conceptosIngreso).
  function renderConceptos(nora) {
    const cont = $('i-conceptos');
    const actual = (cont.querySelector('input:checked') || {}).value || 'Sueldo';
    const propios = (S.plan && Array.isArray(S.plan.datos.conceptosIngreso)) ? S.plan.datos.conceptosIngreso : [];
    const lista = [['Sueldo', 'Sueldo'], ['SAC', 'Aguinaldo'], ['Reintegro', 'Reintegro'], ...(nora ? [['Nora', 'Alquiler de Nora']] : []), ...propios.map((c) => [c, c]), ['Otro', 'Otro']];
    const valor = lista.some(([v]) => v === actual) ? actual : 'Sueldo';
    const legend = cont.querySelector('legend');
    cont.replaceChildren(legend, ...lista.map(([v, t]) => { const lab = el('label'); const inp = el('input'); inp.type = 'radio'; inp.name = 'concepto'; inp.value = v; inp.checked = v === valor; lab.append(inp, el('span', null, t)); return lab; }),
      ...(S.plan ? [(() => { const b = el('button', 'chip-nueva'); b.type = 'button'; b.append(ICON('mas'), 'Nuevo'); b.setAttribute('aria-expanded', String(!$('i-nuevo').hidden)); b.addEventListener('click', () => { $('i-nuevo').hidden = false; $('i-nuevo-nombre').focus(); }); return b; })()] : []));
  }
  $('i-nuevo-cancelar').addEventListener('click', () => { $('i-nuevo').hidden = true; $('i-nuevo-nombre').value = ''; });
  $('i-nuevo-nombre').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('i-nuevo-ok').click(); } });
  $('i-nuevo-ok').addEventListener('click', async () => {
    const crudo = $('i-nuevo-nombre').value.trim().replace(/\s+/g, ' ');
    if (!crudo) { $('i-nuevo-nombre').focus(); return; }
    const nombre = crudo.charAt(0).toUpperCase() + crudo.slice(1);
    const reservados = ['sueldo', 'sac', 'aguinaldo', 'reintegro', 'otro', 'nora'];
    const propios = Array.isArray(S.plan.datos.conceptosIngreso) ? S.plan.datos.conceptosIngreso : [];
    if (reservados.includes(nombre.toLowerCase()) || propios.some((c) => c.toLowerCase() === nombre.toLowerCase())) { toast(`${nombre} ya está en la lista`); return; }
    const btn = $('i-nuevo-ok'); btn.disabled = true;
    const datos = { ...S.plan.datos, conceptosIngreso: [...propios, nombre] };
    const r = await sb.from('planes').update({ datos }).eq('id', S.plan.id).select('id, datos, creado').single();
    btn.disabled = false;
    if (r.error) { toast('No se pudo crear. Revisá la conexión.'); return; }
    S.plan = r.data; guardarCache(); $('i-nuevo').hidden = true; $('i-nuevo-nombre').value = '';
    planFormPintado = null; render();
    const inp = $('i-conceptos').querySelector(`input[value="${CSS.escape(nombre)}"]`); if (inp) { inp.checked = true; inp.focus(); }
    toast(`Ingreso ${nombre} creado`);
  });

  // ---------- promos ----------
  const DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const POR = { month: 'por mes', week: 'por semana', day: 'por día' };
  const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  const diaSemana = (iso) => ((new Date(dn(iso) * 86400000).getUTCDay() + 6) % 7) + 1; // lunes = 1
  async function cargarPromos() {
    try { const c = JSON.parse(localStorage.getItem('mg-promos') || 'null'); if (c) { S.promos = c; renderPromos(); } } catch { /* nada */ }
    try {
      const r = await fetch('promos.json', { cache: 'no-cache' });
      if (!r.ok) return;
      S.promos = await r.json();
      try { localStorage.setItem('mg-promos', JSON.stringify(S.promos)); } catch { /* nada */ }
      renderPromos();
    } catch { /* sin señal: queda la copia */ }
  }
  const vigentes = (iso) => ((S.promos && S.promos.promos) || []).filter((p) => p.desde <= iso && p.hasta >= iso);
  const promosDelDia = (iso) => vigentes(iso).filter((p) => p.dias.includes(diaSemana(iso)));
  function topeSemana() { return Number(S.plan && S.plan.datos.topeSuperSemana) || 150000; }
  function devolucion(p, compra) { const d = compra * p.porcentaje / 100; return p.tope ? Math.min(d, p.tope) : d; }

  function renderPromos() {
    if (!S.promos) return;
    const hoy = hoyISO();
    // Tarjeta en Hoy: la promo de hoy o la próxima
    let dia = hoy, lista = promosDelDia(hoy), dentro = 0;
    while (!lista.length && dentro < 7) { dentro++; dia = isoDe(dn(hoy) + dentro); lista = promosDelDia(dia); }
    const card = $('promo-hoy');
    if (lista.length) {
      const cuando = dentro === 0 ? 'Hoy' : dentro === 1 ? 'Mañana' : titulo(DIAS[diaSemana(dia)]);
      $('promo-hoy-tit').textContent = `${cuando}: ` + lista.map((p) => `${p.porcentaje}% en ${p.comercio}`).join(' y ');
      const p = lista[0];
      $('promo-hoy-sub').textContent = [p.debito ? 'Con débito vía MODO' : 'Solo crédito', p.tope ? `tope ${peso(p.tope)} ${POR[p.topePor] || ''}` : 'sin tope', p.locales[0] ? `más cerca: ${titulo(p.locales[0].direccion)}` : ''].filter(Boolean).join(' · ');
      card.classList.toggle('es-hoy', dentro === 0);
      card.hidden = false;
    } else card.hidden = true;

    // Vista Promos: la semana que empieza hoy
    const fecha = (iso) => { const [y, m, d] = iso.split('-'); return `${Number(d)}/${Number(m)}`; };
    $('promos-fuente').textContent = `${S.promos.banco} con MODO, comercios del Gran Mendoza. Actualizado el ${fecha(S.promos.actualizado)}. Pagá con MODO eligiendo la tarjeta de débito. Se revisa todos los días: si MODO publica promos nuevas, aparecen solas.`;
    const semana = $('promos-dias');
    const bloques = [];
    for (let i = 0; i < 7; i++) {
      const iso = isoDe(dn(hoy) + i);
      const ps = promosDelDia(iso);
      if (!ps.length) continue;
      const sec = el('div', 'seccion');
      const head = el('div', 'seccion-head');
      head.append(el('h3', null, (i === 0 ? 'Hoy, ' : i === 1 ? 'Mañana, ' : '') + `${i > 1 ? titulo(DIAS[diaSemana(iso)]) : DIAS[diaSemana(iso)]} ${fecha(iso)}`));
      sec.append(head);
      const ul = el('ul', 'card lista promos');
      ps.forEach((p) => ul.append(filaPromo(p, i === 0)));
      sec.append(ul);
      bloques.push(sec);
    }
    semana.replaceChildren(...(bloques.length ? bloques : [el('p', 'ayuda', 'No hay promos cargadas para esta semana.')]));
    const sin = S.promos.sinPromo || [];
    $('promos-sin').textContent = sin.length ? `Sin promo ${S.promos.banco} en MODO este mes: ${sin.join(', ')}.` : '';
  }

  function filaPromo(p, esHoy) {
    const li = el('li', 'promo' + (esHoy ? ' hoy' : ''));
    const top = el('div', 'promo-top');
    const izq = el('div');
    izq.append(el('p', 'promo-nombre', p.comercio));
    const chips = el('p', 'promo-chips');
    chips.append(el('span', 'estado ' + (p.debito ? 'debito' : 'credito'), p.debito ? 'Acepta débito' : 'Solo crédito'));
    if (p.tope) chips.append(el('span', 'sec', `Tope ${peso(p.tope)} ${POR[p.topePor] || ''}`));
    if (p.minimo) chips.append(el('span', 'sec', `Mínimo ${peso(p.minimo)}`));
    izq.append(chips);
    top.append(izq, el('span', 'promo-pct num', p.porcentaje + '%'));
    li.append(top);
    const sem = topeSemana();
    const ideal = p.tope ? p.tope * 100 / p.porcentaje : null;
    const partes = [];
    if (!p.minimo || sem >= p.minimo) partes.push(`Con la compra de la semana (${peso(sem)}) te devuelven ${peso(devolucion(p, sem))}.`);
    else partes.push(`Pide un mínimo de ${peso(p.minimo)}, más que tu compra semanal de ${peso(sem)}.`);
    if (ideal) partes.push(`El tope se llena con ${peso(ideal)}${p.topePor === 'month' ? ', una vez por mes' : ''}.`);
    // Si cubre todo el mes que viene en la semana, decirlo así (MODO a veces extiende la promo del mes anterior).
    const finSemana = isoDe(dn(hoyISO()) + 6), mesFin = finSemana.slice(0, 7);
    const ultimoDia = isoDe(dn(mesFin + '-01') + 31).slice(0, 7) + '-01';
    partes.push(p.hasta >= isoDe(dn(ultimoDia) - 1) ? `Vale todo ${MESES[Number(mesFin.slice(5)) - 1]}${p.hasta > isoDe(dn(ultimoDia) - 1) ? `, hasta el ${fechaCorta(p.hasta)}` : ''}.` : `Vale hasta el ${fechaCorta(p.hasta)}.`);
    li.append(el('p', 'promo-cuenta', partes.join(' ')));
    if (p.locales && p.locales.length) {
      const det = el('details', 'promo-locales');
      det.append(el('summary', null, p.locales.length === 1 ? 'Dónde: 1 local' : `Dónde: ${p.locales.length} locales`));
      const ul = el('ul');
      p.locales.forEach((l) => {
        const a = el('a', null, titulo(l.direccion));
        a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${p.comercio} ${l.direccion}, ${l.zona || ''}, Mendoza`);
        a.target = '_blank'; a.rel = 'noopener';
        const item = el('li'); item.append(a, el('span', 'sec', ' ' + titulo(l.zona))); ul.append(item);
      });
      det.append(ul);
      li.append(det);
    }
    const ver = el('a', 'link', 'Ver condiciones en MODO'); ver.href = p.url; ver.target = '_blank'; ver.rel = 'noopener';
    li.append(ver);
    return li;
  }

  // ---------- importar el PDF del resumen de la tarjeta ----------
  // Se lee en el teléfono con pdf.js: el PDF no sale del dispositivo. Toma las líneas que empiezan con una fecha
  // y terminan con un monto, y deja elegir qué sumar y en qué categoría.
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/';
  const MES3 = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };
  let importables = [];

  async function lineasDelPdf(file) {
    const pdfjs = await import(PDFJS + 'pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const lineas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      const filas = new Map();
      for (const it of items) {
        if (!it.str || !it.str.trim()) continue;
        const y = Math.round(it.transform[5] / 3); // agrupa lo que está a la misma altura
        if (!filas.has(y)) filas.set(y, []);
        filas.get(y).push(it);
      }
      [...filas.entries()].sort((a, b) => b[0] - a[0]).forEach(([, its]) => {
        lineas.push(its.sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str.trim()).join(' ').replace(/\s+/g, ' '));
      });
    }
    return lineas;
  }

  const anio = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  function fechaDeTexto(t) {
    let m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
    if (m) return { iso: `${anio(m[3])}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, resto: t.slice(m[0].length) };
    m = t.match(/^(\d{1,2})[-/ .]([A-Za-zé]{3})[a-zé]*[-/ .](\d{2,4})\b/i);
    if (m && MES3[m[2].toLowerCase()]) return { iso: `${anio(m[3])}-${String(MES3[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`, resto: t.slice(m[0].length) };
    return null;
  }
  const NO_COMPRA = /saldo anterior|su pago|pago en pesos|pago en d[oó]lares|pago minimo|pago m[ií]nimo|saldo actual|total consumos|total a pagar|cr[eé]dito|bonificaci[oó]n|devoluci[oó]n|reintegro/i;
  function parsearResumen(lineas) {
    const out = [];
    for (const linea of lineas) {
      const f = fechaDeTexto(linea);
      if (!f || NO_COMPRA.test(linea)) continue; // solo las líneas que empiezan con fecha
      if (!/^20[2-4]\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(f.iso)) continue;
      const resto = f.resto;
      const montos = [...resto.matchAll(/(-?)(\d{1,3}(?:\.\d{3})*,\d{2})(-?)(?=\s|$)/g)];
      if (!montos.length) continue;
      const m = montos[0];
      if (m[1] || m[3]) continue; // negativo: pago o devolución
      const monto = parseMonto(m[2]);
      if (!(monto > 0)) continue;
      let det = resto.slice(0, m.index);
      const cuota = det.match(/\b(?:C\.?|Cuota|CUOTA)\s?(\d{1,2})\/(\d{1,2})\b/);
      det = det.replace(/\b(?:C\.?|Cuota|CUOTA)\s?\d{1,2}\/\d{1,2}\b/, '').replace(/\b\d{5,}\b/g, '').replace(/^[\s*]*(?:K\s+)?[\s*]*/, '').replace(/\s+/g, ' ').trim();
      if (!det || det.length < 2) continue;
      out.push({ fecha: f.iso, detalle: (det + (cuota ? ` (cuota ${Number(cuota[1])}/${Number(cuota[2])})` : '')).slice(0, 60), monto });
    }
    return out;
  }
  const PISTAS = [
    ['super', /changomas|chango mas|vea\b|carrefour|coto|jumbo|\bdia\b|disco|makro|vital|maxiconsumo|yaguar|atomo|mayorista|super|frioteka|benedetti|granja/i],
    ['nafta', /ypf|shell|axion|puma|masetto|combustible|gnc|estacion/i],
    ['delivery', /pedidos ?ya|rappi|mc ?donald|burger|delivery/i],
  ];
  function adivinarCategoria(det) {
    const cats = (S.plan && S.plan.datos.categorias) || [];
    for (const [clave, re] of PISTAS) if (re.test(det) && cats.some((c) => c.clave === clave)) return clave;
    return (cats.find((c) => c.clave === 'varios') || cats[0] || {}).clave;
  }
  const yaImportado = (r) => S.gastos.some((g) => esResumen(g) && g.fecha === r.fecha && Number(g.monto) === r.monto && (g.detalle || '') === r.detalle);

  $('r-pdf').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!S.plan) { mostrar('r-estado', 'Primero cargá el plan del mes en Ajustes.'); return; }
    mostrar('r-estado', 'Leyendo el resumen…');
    try {
      importables = parsearResumen(await lineasDelPdf(file)).map((r) => ({ ...r, categoria: adivinarCategoria(r.detalle), repetida: yaImportado(r) }));
    } catch (err) {
      console.warn(err);
      mostrar('r-estado', 'No se pudo leer el PDF. Probá con el resumen electrónico original que baja del banco (no una foto ni un escaneo).');
      return;
    }
    if (!importables.length) { mostrar('r-estado', 'No encontré compras en ese PDF. Si es el resumen del banco, pasámelo y ajusto la lectura para ese formato.'); return; }
    mostrar('r-estado', '');
    pintarPreview();
  });
  function pintarPreview() {
    const cats = (S.plan && S.plan.datos.categorias) || [];
    $('r-titulo').textContent = `${importables.length} compras encontradas`;
    $('r-lista').replaceChildren(...importables.map((r, i) => {
      const li = el('li', 'importar-fila' + (r.repetida ? ' repetida' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !r.repetida; cb.id = 'r-' + i; cb.setAttribute('aria-label', `Importar ${r.detalle}`);
      r.elegida = cb.checked;
      cb.addEventListener('change', () => { r.elegida = cb.checked; totalPreview(); });
      const det = el('label', 'mov-det'); det.htmlFor = cb.id;
      det.append(el('p', null, r.detalle), el('p', 'sec', fechaCorta(r.fecha) + (r.repetida ? ' · ya importado' : '')));
      const sel = el('select'); sel.setAttribute('aria-label', 'Categoría de ' + r.detalle);
      cats.forEach((c) => { const o = el('option', null, c.nombre); o.value = c.clave; o.selected = c.clave === r.categoria; sel.append(o); });
      sel.addEventListener('change', () => { r.categoria = sel.value; });
      li.append(cb, det, el('span', 'num', peso(r.monto)), sel);
      return li;
    }));
    totalPreview();
    $('r-preview').hidden = false;
    $('r-preview').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function totalPreview() {
    const el2 = importables.filter((r) => r.elegida);
    $('r-total').textContent = `${el2.length} elegidas · ${peso(el2.reduce((s, r) => s + r.monto, 0))}`;
  }
  $('r-cancelar').addEventListener('click', () => { importables = []; $('r-preview').hidden = true; });
  $('r-importar').addEventListener('click', async () => {
    const rows = importables.filter((r) => r.elegida).map((r) => ({ plan_id: S.plan.id, fecha: r.fecha, categoria: r.categoria, monto: r.monto, medio: RESUMEN, detalle: r.detalle }));
    if (!rows.length) { toast('No elegiste ninguna compra.'); return; }
    const b = $('r-importar'); b.disabled = true;
    const { data, error } = await sb.from('gastos').insert(rows).select('id, fecha, categoria, monto, medio, detalle, creado');
    b.disabled = false;
    if (error) { toast('No se pudo importar. Revisá la conexión.'); return; }
    S.gastos = [...data, ...S.gastos].sort((a, b2) => b2.fecha.localeCompare(a.fecha) || String(b2.creado).localeCompare(String(a.creado)));
    guardarCache(); importables = []; $('r-preview').hidden = true; render();
    toast(`Importadas ${data.length} compras del resumen`);
  });
  function renderResumenCats() {
    const rows = S.gastos.filter(esResumen);
    const box = $('resumen-cats');
    box.hidden = !rows.length;
    if (!rows.length) { box.replaceChildren(); return; }
    const porCat = new Map();
    rows.forEach((g) => porCat.set(g.categoria, (porCat.get(g.categoria) || 0) + Number(g.monto)));
    const linea = (a, b, cls) => { const d = el('div', 'linea' + (cls ? ' ' + cls : '')); d.append(el('span', null, a), el('span', 'num', b)); return d; };
    box.replaceChildren(...[...porCat.entries()].sort((a, b) => b[1] - a[1]).map(([c, m]) => linea(catNombre(c), peso(m))),
      linea('Total importado', peso(rows.reduce((s, g) => s + Number(g.monto), 0)), 'total'));
  }

  // ---------- Face ID / huella (passkeys de Supabase) ----------
  const hayPasskeys = () => !!(window.PublicKeyCredential && sb && sb.auth.signInWithPasskey);
  if (hayPasskeys()) { $('l-passkey').hidden = false; $('b-passkey').hidden = false; }
  const errorPasskey = (m) => (/not ?allowed|cancel|abort/i.test(m) ? 'Se canceló.' : /disabled|not enabled|passkey.*(off|enabled)/i.test(m) ? 'Face ID todavía no está habilitado en la cuenta de la app.' : 'No se pudo: ' + m);
  $('l-passkey').addEventListener('click', async () => {
    mostrar('l-error', '');
    const b = $('l-passkey'); b.disabled = true;
    const { error } = await sb.auth.signInWithPasskey();
    b.disabled = false;
    if (error) mostrar('l-error', errorPasskey(error.message || '') + ' Si es la primera vez, entrá con mail y contraseña y activalo en Ajustes.');
  });
  $('b-passkey').addEventListener('click', async () => {
    const b = $('b-passkey'); b.disabled = true;
    const { error } = await sb.auth.registerPasskey();
    b.disabled = false;
    if (error) { mostrar('pk-msg', errorPasskey(error.message || '')); return; }
    try { localStorage.setItem('mg-passkey', '1'); } catch { /* nada */ }
    mostrar('pk-msg', 'Listo. La próxima vez tocá "Entrar con Face ID o huella".');
  });

  // ---------- navegación ----------
  const VISTAS = ['hoy', 'mes', 'cargar', 'cuenta', 'ajustes', 'promos'];
  function irA() {
    if (!S.user) return;
    const h = location.hash.replace('#', '');
    if (h === 'editar' && !editando) { location.replace('#cargar'); return; }
    if (h !== 'editar') salirEdicion();
    const v = h === 'editar' ? 'cargar' : VISTAS.includes(h) ? h : 'hoy';
    VISTAS.forEach((x) => { $('v-' + x).hidden = x !== v; });
    const tab = v === 'promos' ? 'hoy' : v;
    document.querySelectorAll('.tabs a').forEach((a) => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'cargar') { if (!$('g-fecha').value) $('g-fecha').value = hoyISO(); if (!editando) setTimeout(() => $('g-monto').focus(), 60); }
    if (v === 'cuenta' && !$('i-fecha').value) $('i-fecha').value = hoyISO();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', irA);

  // ---------- formularios ----------
  $('form-gasto').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!S.plan) { mostrar('g-error', 'Primero cargá el plan del mes en Ajustes.'); return; }
    const f = e.currentTarget;
    const monto = parseMonto($('g-monto').value);
    if (!(monto > 0)) { $('g-monto').setAttribute('aria-invalid', 'true'); mostrar('g-error', 'Escribí el monto, por ejemplo 45.000 o 45000,50.'); $('g-monto').focus(); return; }
    $('g-monto').removeAttribute('aria-invalid'); mostrar('g-error', '');
    const fd = new FormData(f);
    const row = { fecha: fd.get('fecha') || hoyISO(), categoria: fd.get('categoria'), medio: fd.get('medio'), detalle: String(fd.get('detalle') || '').trim() || null, monto };
    if (!row.categoria) { mostrar('g-error', 'Elegí una categoría.'); return; }
    const id = editando;
    const orig = id && S.gastos.find((x) => x.id === id);
    if (orig && esResumen(orig)) row.medio = RESUMEN; // lo importado del resumen sigue fuera del presupuesto
    const btn = $('g-guardar'); const textoBtn = btn.textContent; btn.disabled = true; btn.textContent = 'Guardando…';
    const cols = 'id, fecha, categoria, monto, medio, detalle, creado';
    const { data, error } = id ? await sb.from('gastos').update(row).eq('id', id).select(cols).single()
      : await sb.from('gastos').insert({ ...row, plan_id: S.plan.id }).select(cols).single();
    btn.disabled = false; btn.textContent = textoBtn;
    if (error) { mostrar('g-error', 'No se guardó. Revisá la conexión y probá de nuevo.'); return; }
    S.gastos = [data, ...S.gastos.filter((x) => x.id !== data.id)].sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.creado).localeCompare(String(a.creado)));
    guardarCache();
    salirEdicion();
    $('g-monto').value = ''; $('g-detalle').value = '';
    render();
    toast(id ? `Cambios guardados: ${peso(monto)} en ${catNombre(row.categoria)}` : `Guardado: ${peso(monto)} en ${catNombre(row.categoria)}`);
    location.hash = '#hoy';
  });

  $('form-ingreso').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!S.plan) { mostrar('i-error', 'Primero cargá el plan del mes en Ajustes.'); return; }
    const monto = parseMonto($('i-monto').value);
    if (!(monto > 0)) { $('i-monto').setAttribute('aria-invalid', 'true'); mostrar('i-error', 'Escribí el monto, por ejemplo 1.500.000.'); return; }
    $('i-monto').removeAttribute('aria-invalid'); mostrar('i-error', '');
    const fd = new FormData(e.currentTarget);
    const row = { plan_id: S.plan.id, concepto: fd.get('concepto'), monto, fecha: $('i-fecha').value || hoyISO() };
    const { data, error } = await sb.from('ingresos').insert(row).select('id, fecha, concepto, monto, creado').single();
    if (error) { mostrar('i-error', 'No se guardó. Revisá la conexión y probá de nuevo.'); return; }
    S.ingresos = [data, ...S.ingresos]; guardarCache(); $('i-monto').value = ''; render(); toast(esIngresoNora(data) ? `Guardado aparte, en la plata de Nora: ${peso(monto)}` : `Ingreso guardado: ${peso(monto)}`);
  });

  function leerPlanForm() {
    const n = (id) => { const v = parseMonto($(id).value); return Number.isFinite(v) ? v : 0; };
    const lista = (cont) => [...$(cont).querySelectorAll('input')].map((i) => ({ clave: i.dataset.clave, nombre: i.dataset.nombre, ...(i.dataset.nota ? { nota: i.dataset.nota } : {}), v: n(i.id) }));
    const prev = (S.plan && S.plan.datos) || {};
    return {
      ...prev,
      nombre: $('p-nombre').value.trim() || 'Ciclo',
      inicio: $('p-inicio').value, cierre: $('p-cierre').value, vence: $('p-vence').value,
      resguardo: n('p-resguardo'), yaEntro: n('p-yaentro'), cuotas: n('p-cuotas'), serviciosTarjeta: n('p-servtarj'), topeSuperSemana: n('p-super'),
      categorias: lista('p-cats').map(({ v, ...c }) => ({ ...c, presupuesto: v })),
      fijos: lista('p-fijos').map(({ v, ...c }) => ({ ...c, monto: v })),
      sueldoEsperado: n('p-sueldo'),
      reintegro: { ...(prev.reintegro || { nombre: 'Reintegro' }), monto: n('p-reint') },
    };
  }

  $('form-plan').addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = leerPlanForm();
    if (!datos.inicio || !datos.cierre || datos.cierre < datos.inicio) { toast('Revisá las fechas: el cierre tiene que ser después del inicio.'); return; }
    const r = S.plan ? await sb.from('planes').update({ datos }).eq('id', S.plan.id).select('id, datos, creado').single()
      : await sb.from('planes').insert({ datos }).select('id, datos, creado').single();
    if (r.error) { toast('No se guardó el plan. Revisá la conexión.'); return; }
    S.plan = r.data; guardarCache(); planFormPintado = null; render();
    mostrar('p-ok', 'Plan guardado.'); setTimeout(() => mostrar('p-ok', ''), 2500);
  });

  // Plan que llega por link: #plan=<base64url>
  let planPendiente = null;
  function leerPlanDelLink() {
    const m = location.hash.match(/^#plan=([A-Za-z0-9_-]+)/);
    if (!m) return;
    try {
      const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(escape(atob(b64)));
      const datos = JSON.parse(json);
      if (!datos.inicio || !datos.cierre || !Array.isArray(datos.categorias)) throw new Error('plan incompleto');
      planPendiente = datos;
      try { sessionStorage.setItem('mg-plan-pendiente', JSON.stringify(datos)); } catch { /* nada */ }
    } catch { toast('El link del plan está incompleto.'); }
    history.replaceState(null, '', location.pathname + '#hoy');
  }
  function ofrecerPlan() {
    if (!planPendiente) { try { planPendiente = JSON.parse(sessionStorage.getItem('mg-plan-pendiente') || 'null'); } catch { /* nada */ } }
    if (!planPendiente || !S.user) return;
    $('banner-plan-nombre').textContent = planPendiente.nombre || 'plan nuevo';
    $('banner-plan').hidden = false;
  }
  function cerrarBanner() { planPendiente = null; try { sessionStorage.removeItem('mg-plan-pendiente'); } catch { /* nada */ } $('banner-plan').hidden = true; }
  $('plan-rechazar').addEventListener('click', cerrarBanner);
  $('plan-aceptar').addEventListener('click', async () => {
    const b = $('plan-aceptar'); b.disabled = true;
    if (S.plan) await sb.from('planes').update({ activo: false }).eq('id', S.plan.id);
    const { gastos: iniciales, ...datos } = planPendiente; // el link puede traer gastos ya hechos
    // Lo que el usuario ya tenía prendido (Nora, pagos de mamá) sigue en el plan nuevo si el link no lo trae.
    const anterior = (S.plan && S.plan.datos) || {};
    if (datos.nora == null && (anterior.nora || usaNora())) datos.nora = true;
    if (datos.tareasMama == null && Array.isArray(anterior.tareasMama)) datos.tareasMama = anterior.tareasMama;
    if (datos.conceptosIngreso == null && Array.isArray(anterior.conceptosIngreso)) datos.conceptosIngreso = anterior.conceptosIngreso;
    const { data, error } = await sb.from('planes').insert({ datos }).select('id, datos, creado').single();
    if (error) { b.disabled = false; toast('No se pudo cargar el plan. Revisá la conexión.'); return; }
    let cargados = [];
    if (Array.isArray(iniciales) && iniciales.length) {
      const r = await sb.from('gastos').insert(iniciales.map((g) => ({ plan_id: data.id, fecha: g.fecha, categoria: g.categoria, monto: g.monto, medio: g.medio || null, detalle: g.detalle || null })))
        .select('id, fecha, categoria, monto, medio, detalle, creado');
      if (!r.error) cargados = r.data || [];
    }
    b.disabled = false;
    // Lo de Nora del ciclo que se cierra pasa al historial para que el saldo siga.
    S.noraAntes = { gastos: S.noraAntes.gastos.concat(S.gastos.filter(esNora)), ingresos: S.noraAntes.ingresos.concat(S.ingresos.filter(esIngresoNora)) };
    cerrarBanner(); S.plan = data; S.gastos = cargados; S.ingresos = []; S.pagos = []; guardarCache(); planFormPintado = null; render(); toast('Plan cargado');
  });

  // Copia
  function copiaTexto() { return JSON.stringify({ app: 'mis-gastos', exportado: new Date().toISOString(), plan: S.plan, gastos: S.gastos, ingresos: S.ingresos, pagos: S.pagos, tareas: S.tareas }, null, 2); }
  $('b-exportar').addEventListener('click', () => {
    const blob = new Blob([copiaTexto()], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `mis-gastos-${hoyISO()}.json`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('b-copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(copiaTexto()); mostrar('b-msg', 'Copia en el portapapeles.'); } catch { mostrar('b-msg', 'Tu navegador no dejó copiar. Usá Descargar copia.'); }
  });

  // ---------- sesión ----------
  async function entrar(crear) {
    if (!sb) { mostrar('l-error', 'Falta conectar la app: pegá arriba el link de conexión.'); $('c-link').focus(); return; }
    const email = $('l-email').value.trim(), pass = $('l-pass').value;
    mostrar('l-error', ''); mostrar('l-ok', '');
    if (!/^\S+@\S+\.\S+$/.test(email)) { mostrar('l-error', 'Escribí un mail válido.'); return; }
    if (pass.length < 8) { mostrar('l-error', 'La contraseña tiene que tener al menos 8 caracteres.'); return; }
    const btn = crear ? $('l-crear') : $('l-entrar'); btn.disabled = true;
    const r = crear ? await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: location.origin + location.pathname } })
      : await sb.auth.signInWithPassword({ email, password: pass });
    btn.disabled = false;
    if (r.error) {
      const m = r.error.message || '';
      mostrar('l-error', /Invalid login/i.test(m) ? 'Mail o contraseña incorrectos.' : /not confirmed/i.test(m) ? 'Falta confirmar el mail: abrí el link que te llegó y volvé a entrar.' : /already registered/i.test(m) ? 'Ese mail ya tiene cuenta. Tocá Entrar.' : 'No se pudo: ' + m);
      return;
    }
    if (crear && !r.data.session) mostrar('l-ok', 'Listo. Te llegó un mail de Supabase para confirmar la cuenta (mirá también en spam). Tocá el link: si abre una página que no carga, no pasa nada, la cuenta igual queda confirmada. Después volvé acá y tocá Entrar.');
  }
  $('form-login').addEventListener('submit', (e) => { e.preventDefault(); entrar(false); });
  $('l-crear').addEventListener('click', () => entrar(true));
  // Al cerrar sesión se borra la copia local de esa cuenta: si otra persona entra en el mismo teléfono, no ve nada ajeno.
  function limpiarDatos() {
    Object.assign(S, { plan: null, gastos: [], ingresos: [], pagos: [], tareas: [], noraAntes: { gastos: [], ingresos: [] } });
    planFormPintado = null; editando = null;
  }
  $('b-salir').addEventListener('click', async () => {
    try { localStorage.removeItem(cacheKey()); } catch { /* nada */ }
    await sb.auth.signOut();
  });

  // Invitar: el link de conexión sin plan. Cada persona crea su cuenta y ve solo lo suyo.
  function linkInvitacion() {
    const b64 = btoa(JSON.stringify({ u: CFG.supabaseUrl, k: CFG.supabaseKey })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return location.origin + location.pathname + '#conectar=' + b64;
  }
  $('b-invitar').addEventListener('click', async () => {
    const url = linkInvitacion();
    const texto = 'Te paso la app Mis gastos. Abrí el link, tocá "crear mi cuenta" con tu mail y armá tu plan en Ajustes. Lo que cargues lo ves solo vos.';
    if (navigator.share) { try { await navigator.share({ title: 'Mis gastos', text: texto, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(texto + '\n' + url); mostrar('inv-msg', 'Link copiado. Mandáselo por WhatsApp o mail.'); }
    catch { mostrar('inv-msg', url); }
  });

  function aplicarSesion(session) {
    const user = session ? session.user : null;
    const cambio = (user && user.id) !== (S.user && S.user.id);
    S.user = user;
    document.body.classList.toggle('sin-sesion', !user);
    $('v-login').hidden = !!user;
    if (!user) { limpiarDatos(); VISTAS.forEach((x) => { $('v-' + x).hidden = true; }); setSync('offline', 'Sin sesión'); $('ciclo').textContent = ''; return; }
    $('s-email').textContent = 'Entraste como ' + user.email;
    if (cambio) { limpiarDatos(); leerCache(); render(); irA(); ofrecerPlan(); cargarTodo(); }
  }

  // ---------- arranque ----------
  leerPlanDelLink();
  cargarPromos();
  if (!conectado) {
    document.body.classList.add('sin-sesion');
    $('v-login').hidden = false;
    $('form-conectar').hidden = false;
    setSync('offline', 'Sin configurar');
    $('form-conectar').addEventListener('submit', (e) => {
      e.preventDefault();
      let r = null;
      try { r = guardarConexion($('c-link').value.trim()); } catch { r = null; }
      if (!r) { mostrar('c-error', 'Ese link no sirve. Copialo entero desde el chat, con todo lo que viene después de #conectar=.'); return; }
      location.replace(location.pathname + (r.plan ? '#plan=' + r.plan : '#hoy'));
      location.reload();
    });
  } else {
    sb.auth.getSession().then(({ data }) => aplicarSesion(data.session));
    sb.auth.onAuthStateChange((_ev, session) => aplicarSesion(session));
    window.addEventListener('online', () => S.user && cargarTodo());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.user) cargarTodo(); });
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
