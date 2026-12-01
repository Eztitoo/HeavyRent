/**
 * HeavyRent — reglas de entrada reutilizables.
 * Semana 6: validación de datos antes del procesamiento.
 * No reemplaza los controles obligatorios de un servidor real.
 */
(function (root, factory) {
  const api = factory();
  root.HeavyRentValidation = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;
  const TYPES = ['Retroexcavadora','Excavadora','Cargador frontal','Bulldozer','Rodillo compactador','Motoniveladora'];
  const clean = (s) => String(s ?? '').trim();
  const normalizeRut = (s) => clean(s).replace(/\./g,'').replace(/-/g,'').toUpperCase();

  function validRut(value) {
    const rut = normalizeRut(value);
    if (!/^\d{7,8}[0-9K]$/.test(rut)) return false;
    const body = rut.slice(0,-1);
    let total = 0, factor = 2;
    for (let i=body.length-1;i>=0;i--) {
      total += Number(body[i])*factor;
      factor = factor === 7 ? 2 : factor + 1;
    }
    const remainder = 11 - (total % 11);
    const digit = remainder === 11 ? '0' : remainder === 10 ? 'K' : String(remainder);
    return digit === rut.slice(-1);
  }

  function localToday() {
    const d = new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function validDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false;
    const [year,month,day] = iso.split('-').map(Number);
    const d = new Date(Date.UTC(year,month-1,day));
    return d.getUTCFullYear()===year && d.getUTCMonth()+1===month && d.getUTCDate()===day;
  }
  function rentalDays(start,end) {
    if(!validDate(start)||!validDate(end))return 0;
    const a = Date.parse(start+'T00:00:00Z');
    const b = Date.parse(end+'T00:00:00Z');
    return Math.round((b-a)/DAY_MS)+1; // ambos días incluidos
  }
  function overlaps(start,end,otherStart,otherEnd) {
    return start <= otherEnd && end >= otherStart;
  }

  // Una cotización pendiente no bloquea las fechas. Solo lo hace una reserva confirmada.
  const isConfirmedReservation = (status) => status === 'confirmada';
  function bookingConflicts(start, end, codes, orders, excludeId = null) {
    if (!validDate(start) || !validDate(end)) return [];
    const selectedCodes = Array.isArray(codes) ? codes : [codes];
    return (orders || []).filter(o => o.id !== excludeId && isConfirmedReservation(o.status)
      && overlaps(start, end, o.start, o.end)
      && selectedCodes.some(code => (o.machineCodes || (o.machineCode ? [o.machineCode] : [])).includes(code)));
  }
  function currentReservation(code, orders, today=localToday()) {
    return (orders || []).find(o=>isConfirmedReservation(o.status)
       && (o.machineCodes || (o.machineCode ? [o.machineCode] : [])).includes(code)
       && o.start <= today && today <= o.end) || null;
  }
  function equipmentStatus(machine, orders, today=localToday()) {
    if (machine.status === 'mantenimiento') return 'mantenimiento';
    return currentReservation(machine.code,orders,today) ? 'ocupado' : 'disponible';
  }

  /** Devuelve {ok, errors, days, total}, sin mutar los datos de entrada. */
  function validateBooking(form, machines, orders=[], today=localToday()) {
    const selected = Array.isArray(machines) ? machines : machines ? [machines] : [];
    const errors = {};
    const name = clean(form.name);
    const rut = clean(form.rut);
    const email = clean(form.email);
    const phone = clean(form.phone).replace(/[\s+()-]/g,'');
    const location = clean(form.location);
    const customerType = form.customerType || 'persona';
    if (!['persona','empresa'].includes(customerType)) errors.customerType = 'Selecciona persona o empresa.';
    if (name.length < 5 || name.length > 80 || !name.includes(' ')) errors.name = customerType === 'empresa' ? 'Ingresa nombre y apellido de la persona de contacto.' : 'Ingresa nombre y apellido (5–80 caracteres).';
    if (!validRut(rut)) errors.rut = customerType === 'empresa' ? 'El RUT de la empresa no es válido.' : 'El RUN de la persona no es válido.';
    if (customerType === 'empresa' && (clean(form.company).length < 3 || clean(form.company).length > 80)) errors.company = 'Ingresa la razón social (3–80 caracteres).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) errors.email = 'Escribe un correo electrónico válido.';
    if (!/^9\d{8}$/.test(phone)) errors.phone = 'Ingresa un teléfono móvil chileno de 9 dígitos (9XXXXXXXX).';
    if (!validDate(form.start) || form.start < today) errors.start = 'Selecciona una fecha de inicio válida, desde hoy.';
    const days = rentalDays(form.start,form.end);
    if (!days || days < 1 || days > 30) errors.end = 'La fecha final debe ser igual o posterior al inicio (máximo 30 días).';
    if (location.length < 8 || location.length > 120) errors.location = 'Indica una ubicación de obra de 8 a 120 caracteres.';
    if (form.terms !== true) errors.terms = 'Debes aceptar el almacenamiento de la solicitud en este navegador.';
    if (!selected.length || selected.some(m => m.status === 'mantenimiento')) errors.machine = 'Selecciona maquinaria que no esté en mantenimiento.';
    if (selected.length && !errors.start && !errors.end && bookingConflicts(form.start,form.end,selected.map(m=>m.code),orders).length) {
      errors.end = 'Existe una reserva confirmada para alguno de estos equipos en esas fechas. Elige otro período.';
    }
    return {ok:Object.keys(errors).length===0,errors,days,total:selected.reduce((sum,m)=>sum+m.rate,0)*days};
  }

  function validateMachine(input, machines, currentYear = new Date().getFullYear()) {
    const errors = {};
    const code = clean(input.code).toUpperCase();
    if (!/^HR-\d{3,5}$/.test(code)) errors.code = 'Utiliza un código como HR-007 (3 a 5 dígitos).';
    else if (machines.some(m=>m.code===code)) errors.code = 'Este código de maquinaria ya existe.';
    if (!TYPES.includes(input.type)) errors.type = 'Selecciona una categoría válida.';
    if (clean(input.brand).length < 2) errors.brand = 'Ingresa una marca válida.';
    if (clean(input.model).length < 2) errors.model = 'Ingresa un modelo válido.';
    const year = Number(input.year);
    if (!Number.isInteger(year)||year < 1990||year > currentYear+1) errors.year = 'Ingresa un año válido.';
    const rate = Number(input.rate);
    if (!Number.isInteger(rate)||rate < 50000||rate > 10000000) errors.rate = 'Tarifa entre $50.000 y $10.000.000 CLP.';
    if (!['disponible','mantenimiento'].includes(input.status)) errors.status='Estado no permitido.';
    return {ok:Object.keys(errors).length===0,errors,code,year,rate};
  }
  return {validRut,normalizeRut,validDate,rentalDays,overlaps,validateBooking,validateMachine,localToday,isConfirmedReservation,bookingConflicts,currentReservation,equipmentStatus};
});
