/* HeavyRent — gestión de maquinaria y reservas, versión 1.2 beta. */
(() => {
'use strict';
const V = window.HeavyRentValidation;
const STORAGE_KEY = 'heavyrent_semana6_demo_v1'; // conserva los datos de la versión previa
const INITIAL_MACHINES = [
  {code:'HR-001',type:'Retroexcavadora',brand:'JCB',model:'3CX',year:2022,rate:185000,status:'disponible',image:'retroexcavadora.webp',description:'Excavación, nivelación y movimiento de material en obras urbanas.'},
  {code:'HR-002',type:'Excavadora',brand:'Komatsu',model:'PC210',year:2023,rate:325000,status:'disponible',image:'excavadora.webp',description:'Alto rendimiento para excavaciones profundas y obras de gran escala.'},
  {code:'HR-003',type:'Cargador frontal',brand:'CAT',model:'950 GC',year:2021,rate:295000,status:'disponible',image:'cargador.webp',description:'Carga y transporte de áridos en movimiento de tierras.'},
  {code:'HR-004',type:'Bulldozer',brand:'Komatsu',model:'D65EX',year:2020,rate:375000,status:'mantenimiento',image:'bulldozer.webp',description:'Empuje y nivelación en terrenos de alta exigencia.'},
  {code:'HR-005',type:'Rodillo compactador',brand:'Dynapac',model:'CA250',year:2022,rate:210000,status:'disponible',image:'rodillo.webp',description:'Compactación de suelos y preparación de caminos.'},
  {code:'HR-006',type:'Motoniveladora',brand:'CAT',model:'140K',year:2023,rate:340000,status:'disponible',image:'motoniveladora.webp',description:'Nivelación de superficies y construcción de caminos.'}
];
let store = loadStore();
let cart = [];
let currentOrderId = '';
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const money = n => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n||0);
const safe = x => String(x ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const normalize = x => String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-CL').trim();
const formatDate = s => V.validDate(s) ? new Intl.DateTimeFormat('es-CL',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z')) : String(s||'—');
const magnifier = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m16 16 5 5"></path></svg>';

function loadStore() {
  try {
    const data=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
    if (data && Array.isArray(data.machines) && Array.isArray(data.orders)) return data;
  } catch(e) {console.warn('No se pudieron cargar datos locales',e)}
  const data={machines:INITIAL_MACHINES.map(m=>({...m})),orders:[]};
  try {localStorage.setItem(STORAGE_KEY,JSON.stringify(data))}catch(e){}
  return data;
}
function saveStore() {
  try { localStorage.setItem(STORAGE_KEY,JSON.stringify(store)); return true }
  catch(e) {notify('No se pudieron guardar los datos en este navegador.'); return false}
}
function notify(message) {
  const el=$('#toast');el.textContent=message;el.classList.add('show');
  clearTimeout(notify.timer);notify.timer=setTimeout(()=>el.classList.remove('show'),3800);
}
function getMachine(code) {return store.machines.find(m=>m.code===code)}
function machinePhoto(m) {return 'assets/'+encodeURIComponent(m.image||'excavadora.webp')}
function selectedMachines() {return cart.map(getMachine).filter(Boolean)}
function machineState(m) {return V.equipmentStatus(m,store.orders)}
function statusLabel(s) {return ({disponible:'Disponible',mantenimiento:'En mantención',ocupado:'Ocupado'})[s]||s}
function pill(status) {return `<span class="status-pill ${status==='disponible'?'available':status==='ocupado'?'occupied':'maintenance'}">${safe(statusLabel(status))}</span>`}
function associatedOrders(code) {return store.orders.filter(o=>(o.machineCodes||[o.machineCode]).includes(code))}
function isActiveOrder(o) {return V.isConfirmedReservation(o.status) && o.end>=V.localToday()}
function customerType(o) {return o.customerType==='empresa' || (!o.customerType && o.company) ? 'empresa':'persona'}
function customerName(o) {return customerType(o)==='empresa' ? (o.company||'Empresa sin razón social') : (o.name||'Persona sin nombre')}
function labelOrder(status) {return ({pendiente:'Cotización pendiente',pago_aprobado:'Pago simulado aprobado · pendiente de confirmar',pago_rechazado:'Pago simulado rechazado',confirmada:'Reserva confirmada',cancelada:'Reserva cancelada'})[status]||status}

function showView(name) {
  const permitted=['inicio','catalogo','cotizar','comprobante','solicitudes','administracion'];
  if(!permitted.includes(name))return;
  if(name==='cotizar'&&!cart.length){notify('Agrega una máquina al carrito antes de continuar.');name='catalogo'}
  $$('.view').forEach(v=>v.classList.toggle('hidden',v.id!==`view-${name}`));
  $$('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.go===name));
  if(name==='catalogo')renderCatalog();
  if(name==='cotizar')renderQuote();
  if(name==='administracion')renderAdmin();
  if(name==='solicitudes')$('#lookup-results').innerHTML='<div class="empty-state">Ingresa el RUT o RUN asociado a tu solicitud para consultar su estado.</div>';
  history.replaceState(null,'',`#${name}`);window.scrollTo(0,0);
}
function upcomingReservations(code) {
  return associatedOrders(code).filter(o=>V.isConfirmedReservation(o.status)&&o.start>V.localToday()).sort((a,b)=>a.start.localeCompare(b.start));
}
function renderCatalog() {
  const q=normalize($('#catalog-search').value), type=$('#catalog-type').value, status=$('#catalog-status').value;
  const machines=store.machines.filter(m=>normalize([m.code,m.type,m.brand,m.model].join(' ')).includes(q)
    && (!type||m.type===type) && (!status||machineState(m)===status));
  $('#catalog-count').textContent=`${machines.length} equipos`;
  $('#catalog-grid').innerHTML=machines.length?machines.map(m=>{
    const state=machineState(m), added=cart.includes(m.code), upcoming=upcomingReservations(m.code)[0];
    return `<article class="equipment-card">
      <img class="equipment-image" src="${safe(machinePhoto(m))}" alt="${safe(m.type)} ${safe(m.brand)} ${safe(m.model)}" loading="lazy" />
      <div class="equipment-content"><div class="equipment-overline">${safe(m.code)} · ${safe(m.year)}</div><h3>${safe(m.type)}</h3>
      <p><strong>${safe(m.brand)} ${safe(m.model)}</strong><br/>${safe(m.description||'Equipo de maquinaria pesada para arriendo.')}</p>
      <div class="equipment-meta">${pill(state)}<div class="price-block"><strong>${money(m.rate)}</strong>por día</div></div>
      ${state==='ocupado'?'<p class="card-availability">Ocupado hoy · puedes consultar otras fechas.</p>':''}
      ${state==='disponible'&&upcoming?`<p class="card-availability">Próxima reserva: ${safe(formatDate(upcoming.start))}</p>`:''}
      <button type="button" data-cart="${safe(m.code)}" class="btn ${added?'btn-outline-dark':'btn-primary'}" ${m.status==='mantenimiento'?'disabled':''}>${m.status==='mantenimiento'?'En mantenimiento':added?'Quitar del carrito':'Agregar al carrito →'}</button>
      <div class="card-footer">Precio referencial · sujeto a disponibilidad en las fechas elegidas</div></div></article>`;
  }).join(''):'<div class="empty-state">No se encontraron equipos con esos filtros.</div>';
  $('#cart-banner').classList.toggle('hidden',cart.length===0);
  $('#cart-count').textContent=`${cart.length} ${cart.length===1?'equipo':'equipos'} en el carrito`;
}
function toggleCart(code) {
  const m=getMachine(code);if(!m||m.status==='mantenimiento')return notify('Equipo en mantención: no se puede cotizar.');
  if(cart.includes(code))cart=cart.filter(c=>c!==code);
  else if(cart.length>=3)return notify('Máximo 3 equipos por solicitud.');
  else cart.push(code);
  renderCatalog();notify(cart.includes(code)?`${m.type} agregado al carrito.`:'Equipo quitado del carrito.');
}
function setCustomerFields() {
  const company=$('input[name="client-type"]:checked').value==='empresa';
  $('#company-field').classList.toggle('hidden',!company);
  $('#client-company').required=company;
  $('#client-name-label').textContent=company?'Persona de contacto *':'Nombre completo *';
  $('#client-rut-label').textContent=company?'RUT de la empresa *':'RUN de la persona *';
  $('#client-name').placeholder=company?'Ej.: Andrés Fuentes':'Ej.: Camila Torres';
}
function quoteFormData() {
  const type=$('input[name="client-type"]:checked').value;
  return {customerType:type,name:$('#client-name').value,rut:$('#client-rut').value,email:$('#client-email').value,phone:$('#client-phone').value,
    company:type==='empresa'?$('#client-company').value:'',location:$('#rental-location').value,start:$('#rental-start').value,
    end:$('#rental-end').value,notes:$('#rental-notes').value,terms:$('#accept-terms').checked};
}
function renderQuote() {
  $('#selected-equipment').innerHTML=selectedMachines().map(m=>`<div class="mini-machine"><img src="${safe(machinePhoto(m))}" alt="" /><div><h3>${safe(m.type)}</h3><p>${safe(m.brand)} ${safe(m.model)} · ${safe(m.code)}</p><strong>${money(m.rate)}/día</strong></div></div>`).join('');
  $('#rental-start').min=V.localToday();$('#rental-end').min=V.localToday();
  if(!$('#rental-start').value)$('#rental-start').value=V.localToday();
  if(!$('#rental-end').value||$('#rental-end').value<$('#rental-start').value)$('#rental-end').value=$('#rental-start').value;
  setCustomerFields();updateQuote();clearErrors('#booking-form');
}
function updateAvailabilityNotice() {
  const start=$('#rental-start').value,end=$('#rental-end').value,el=$('#availability-feedback');
  const valid=V.validDate(start)&&V.validDate(end)&&V.rentalDays(start,end)>0;
  const conflicts=valid?V.bookingConflicts(start,end,cart,store.orders):[];
  if(!valid){el.innerHTML='<span>Selecciona un período válido para consultar disponibilidad.</span>';el.className='field wide availability-feedback';return}
  if(conflicts.length){
    const codes=new Set(conflicts.flatMap(o=>o.machineCodes||[o.machineCode]));
    el.innerHTML=`<strong>Fechas no disponibles:</strong> ${safe(Array.from(codes).filter(c=>cart.includes(c)).join(', '))} tiene otra reserva confirmada en este período. Elige otras fechas.`;
    el.className='field wide availability-feedback conflict';
  }else{el.textContent='Sin conflictos con reservas confirmadas en estas fechas.';el.className='field wide availability-feedback ok'}
}
function updateQuote() {
  const days=V.rentalDays($('#rental-start').value,$('#rental-end').value),rate=selectedMachines().reduce((n,m)=>n+m.rate,0);
  $('#summary-rate').textContent=money(rate);
  $('#summary-days').textContent=days>0?`${days} ${days===1?'día':'días'}`:'Revisar fechas';
  $('#summary-total').textContent=days>0?money(rate*days):'—';
  updateAvailabilityNotice();
}
function clearErrors(form) {
  $$(form+' .error').forEach(el=>el.textContent='');
  $$(form+' [aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
  $('#form-summary-error').classList.add('hidden');
}
function applyErrors(errors,fieldMap,formName) {
  clearErrors(formName);
  for(const [key,msg] of Object.entries(errors)){
    const el=$(`#error-${key}`);if(el)el.textContent=msg;
    const field=fieldMap[key]&&$(fieldMap[key]);if(field)field.setAttribute('aria-invalid','true');
  }
}
function submitBooking(ev) {
  ev.preventDefault();const input=quoteFormData();const result=V.validateBooking(input,selectedMachines(),store.orders);
  const map={name:'#client-name',rut:'#client-rut',company:'#client-company',email:'#client-email',phone:'#client-phone',start:'#rental-start',end:'#rental-end',location:'#rental-location',terms:'#accept-terms'};
  if(!result.ok){
    applyErrors(result.errors,map,'#booking-form');$('#form-summary-error').textContent='Revisa los campos marcados antes de continuar.';
    $('#form-summary-error').classList.remove('hidden');$('#booking-form [aria-invalid="true"]')?.focus();notify('Hay datos que debes corregir.');return;
  }
  const id='HR-SOL-'+Date.now().toString(36).toUpperCase();
  const order={id,createdAt:new Date().toISOString(),customerType:input.customerType,name:input.name.trim(),rut:V.normalizeRut(input.rut),
    email:input.email.trim(),phone:input.phone.replace(/[\s+()-]/g,''),company:input.company.trim(),location:input.location.trim(),notes:input.notes.trim(),
    start:input.start,end:input.end,days:result.days,machineCodes:selectedMachines().map(m=>m.code),
    items:selectedMachines().map(m=>({code:m.code,type:m.type,brand:m.brand,model:m.model,rate:m.rate})),total:result.total,status:'pendiente'};
  store.orders.unshift(order);if(!saveStore()){store.orders.shift();return}
  currentOrderId=id;cart=[];$('#booking-form').reset();setCustomerFields();renderReceipt(order);showView('comprobante');notify('Cotización guardada. Pendiente de aprobación por Administración.');
}
function renderReceipt(o) {
  const rows=[['Folio',o.id],[customerType(o)==='empresa'?'Razón social':'Solicitante',customerName(o)],
    [customerType(o)==='empresa'?'RUT empresa':'RUN persona',o.rut],['Contacto',o.name],
    ['Maquinaria',(o.items||[]).map(i=>i.type+' · '+i.code).join(', ')],['Fechas',formatDate(o.start)+' al '+formatDate(o.end)],
    ['Días',String(o.days)],['Total',money(o.total)],['Estado',labelOrder(o.status)]];
  $('#receipt-details').innerHTML=rows.map(([k,v])=>`<div class="receipt-row"><span>${safe(k)}</span><strong>${safe(v)}</strong></div>`).join('');
  $('#payment-result').textContent=o.status==='pendiente'?'':labelOrder(o.status);
  $('#payment-result').className='payment-result '+(o.status==='pago_aprobado'?'success':o.status==='pago_rechazado'?'fail':'');
  $('#demo-approve').disabled=o.status!=='pendiente';$('#demo-reject').disabled=o.status!=='pendiente';
}
function simulatePayment(status) {
  const o=store.orders.find(x=>x.id===currentOrderId);if(!o||o.status!=='pendiente')return;
  o.status=status;if(!saveStore()){o.status='pendiente';return}renderReceipt(o);
  notify(status==='pago_aprobado'?'Pago simulado aprobado. Administración aún debe confirmar la reserva.':'Pago simulado rechazado. No se efectuó ningún cobro.');
}
function lookupRequests() {
  const input=$('#lookup-rut').value;
  if(!V.validRut(input)){notify('Ingresa un RUT o RUN válido.');$('#lookup-results').innerHTML='<div class="empty-state">RUT o RUN no válido.</div>';return}
  const orders=store.orders.filter(o=>o.rut===V.normalizeRut(input));
  $('#lookup-results').innerHTML=orders.length?orders.map(o=>`<article class="order-card"><div><h3>${safe(o.id)} · ${safe((o.items||[]).map(i=>i.type).join(', '))}</h3><p>${safe(formatDate(o.start))} al ${safe(formatDate(o.end))} · ${money(o.total)}</p></div><strong>${safe(labelOrder(o.status))}</strong></article>`).join(''):'<div class="empty-state">No se encontraron solicitudes para ese RUT o RUN.</div>';
}
function fillAdminBrandOptions() {
  const select=$('#admin-brand'),value=select.value;
  const brands=[...new Set(store.machines.map(m=>m.brand))].sort((a,b)=>a.localeCompare(b,'es'));
  select.innerHTML='<option value="">Todas las marcas</option>'+brands.map(b=>`<option value="${safe(b)}">${safe(b)}</option>`).join('');
  select.value=brands.includes(value)?value:'';
}
function renderAdmin() {
  fillAdminBrandOptions();
  const q=normalize($('#admin-search').value),type=$('#admin-type').value,brand=$('#admin-brand').value,status=$('#admin-status').value;
  const filtered=store.machines.filter(m=>normalize([m.code,m.type,m.brand,m.model].join(' ')).includes(q)
    &&(!type||m.type===type)&&(!brand||m.brand===brand)&&(!status||machineState(m)===status));
  $('#admin-count').textContent=`${filtered.length} de ${store.machines.length} equipos`;
  $('#inventory-table').innerHTML=filtered.length?filtered.map(m=>{
    const state=machineState(m),booked=associatedOrders(m.code).some(isActiveOrder);
    const next=upcomingReservations(m.code)[0];
    return `<tr><td><strong>${safe(m.code)}</strong></td><td>${safe(m.type)}<br/><small>${safe(m.brand)} ${safe(m.model)}</small>
      ${next&&state==='disponible'?`<small class="next-booking">Próxima: ${safe(formatDate(next.start))}</small>`:''}</td><td>${money(m.rate)}</td><td>${pill(state)}</td>
      <td><div class="admin-actions"><button type="button" data-machine-detail="${safe(m.code)}" class="btn-detail" title="Ver detalle de ${safe(m.code)}" aria-label="Ver detalle de ${safe(m.code)}">${magnifier}</button>
      <button type="button" data-toggle-status="${safe(m.code)}" class="btn btn-ghost" ${booked?'disabled title="No se puede cambiar a mantención mientras existan reservas confirmadas actuales o futuras"':''}>${m.status==='mantenimiento'?'Liberar':'Marcar mantención'}</button></div></td></tr>`;
  }).join(''):'<tr><td colspan="5" class="no-matches">No se encontraron máquinas con esos criterios.</td></tr>';
  $('#admin-orders').innerHTML=store.orders.length?store.orders.map(o=>{
    const confirmable=['pendiente','pago_aprobado'].includes(o.status);
    const cancellable=['pendiente','pago_aprobado','confirmada','pago_rechazado'].includes(o.status);
    return `<article class="order-card admin-request"><div><h3>${safe(o.id)} · ${safe(customerName(o))}</h3>
      <p>${safe((o.items||[]).map(i=>i.type+' '+i.code).join(', '))} · ${money(o.total)}</p>
      <small>${safe(formatDate(o.start))} al ${safe(formatDate(o.end))} · ${safe(customerType(o)==='empresa'?'RUT empresa':'RUN persona')} ${safe(o.rut)}</small></div>
      <div class="admin-request-actions"><strong>${safe(labelOrder(o.status))}</strong>
        ${confirmable?`<button type="button" class="btn btn-outline-dark" data-confirm-reservation="${safe(o.id)}">Confirmar reserva</button>`:''}
        ${cancellable?`<button type="button" class="text-button danger" data-cancel-reservation="${safe(o.id)}">Cancelar</button>`:''}</div></article>`;
  }).join(''):'<div class="empty-state">No hay solicitudes registradas todavía.</div>';
}
function openMachineDetail(code) {
  const m=getMachine(code);if(!m)return;
  const state=machineState(m);
  $('#machine-detail-title').textContent=`${m.type} · ${m.code}`;
  const active=V.currentReservation(code,store.orders);
  const all=associatedOrders(code).sort((a,b)=>b.start.localeCompare(a.start));
  const makeOrderDetail=o=>{
    const t=customerType(o);
    const fields=[['Solicitud',o.id],['Estado',labelOrder(o.status)],[t==='empresa'?'Empresa':'Persona',customerName(o)],
      [t==='empresa'?'RUT de empresa':'RUN de persona',o.rut],['Contacto responsable',o.name],['Correo',o.email],['Teléfono',o.phone],
      ['Inicio',formatDate(o.start)],['Devolución',formatDate(o.end)],['Obra / destino',o.location],['Total cotizado',money(o.total)]];
    return `<article class="reservation-record"><h4>${safe(formatDate(o.start))} — ${safe(formatDate(o.end))}</h4>
      <dl class="detail-grid">${fields.map(([k,v])=>`<div><dt>${safe(k)}</dt><dd>${safe(v||'—')}</dd></div>`).join('')}</dl></article>`;
  };
  $('#machine-detail-content').innerHTML=`<div class="detail-overview">${pill(state)}<strong>${safe(m.brand)} ${safe(m.model)} · Año ${safe(m.year)}</strong>
    <span>${money(m.rate)} / día · ${safe(m.code)}</span></div>
    ${active?`<div class="detail-callout"><strong>Equipo ocupado actualmente</strong><p>${safe(customerName(active))} · ${safe(formatDate(active.start))} al ${safe(formatDate(active.end))}</p></div>`:''}
    <h3>Reservas y cotizaciones asociadas</h3>
    <p class="detail-note">Consulta cotizaciones y reservas asociadas a este equipo. Solo las confirmadas bloquean fechas.</p>
    ${all.length?all.map(makeOrderDetail).join(''):'<div class="empty-state">Sin solicitudes ni reservas registradas para este equipo.</div>'}`;
  const modal=$('#machine-detail-modal');
  if(typeof modal.showModal==='function')modal.showModal();else modal.setAttribute('open','');
}
function closeMachineDetail() {const modal=$('#machine-detail-modal');if(typeof modal.close==='function')modal.close();else modal.removeAttribute('open')}
function submitInventory(ev) {
  ev.preventDefault();const input={code:$('#machine-code').value,type:$('#machine-type').value,brand:$('#machine-brand').value,model:$('#machine-model').value,year:$('#machine-year').value,rate:$('#machine-rate').value,status:$('#machine-status').value};
  const checked=V.validateMachine(input,store.machines);
  if(!checked.ok){applyErrors(checked.errors,{code:'#machine-code',type:'#machine-type',brand:'#machine-brand',model:'#machine-model',year:'#machine-year',rate:'#machine-rate'},'#inventory-form');$('#inventory-form [aria-invalid="true"]')?.focus();notify('Revisa los campos marcados del inventario.');return}
  const match=INITIAL_MACHINES.find(m=>m.type===input.type);
  const machine={code:checked.code,type:input.type,brand:input.brand.trim(),model:input.model.trim(),year:checked.year,rate:checked.rate,status:input.status,image:match?match.image:'excavadora.webp',description:'Equipo registrado mediante el formulario de administración.'};
  store.machines.push(machine);if(!saveStore()){store.machines.pop();return}
  $('#inventory-form').reset();clearErrors('#inventory-form');renderAdmin();notify(`Equipo ${machine.code} registrado correctamente.`);
}
function toggleStatus(code) {
  const m=getMachine(code);if(!m)return;
  if(m.status==='disponible'&&associatedOrders(code).some(isActiveOrder))return notify('La máquina tiene una reserva confirmada vigente o futura. Cancélala primero si corresponde.');
  const previous=m.status;m.status=m.status==='mantenimiento'?'disponible':'mantenimiento';
  if(!saveStore()){m.status=previous;return}renderAdmin();renderCatalog();notify(`Estado actualizado: ${statusLabel(machineState(m))}.`);
}
function confirmReservation(id) {
  const o=store.orders.find(x=>x.id===id);if(!o||!['pendiente','pago_aprobado'].includes(o.status))return;
  if(!V.validDate(o.end)||o.end<V.localToday())return notify('No puedes confirmar una reserva cuyo período ya terminó.');
  const codes=o.machineCodes||[o.machineCode];
  if(codes.some(code=>!getMachine(code)||getMachine(code).status==='mantenimiento'))return notify('Alguna máquina no está operativa. Revisa el inventario.');
  if(V.bookingConflicts(o.start,o.end,codes,store.orders,o.id).length)return notify('No se pudo confirmar: hay otra reserva confirmada que coincide con estas fechas.');
  const previous=o.status;o.status='confirmada';if(!saveStore()){o.status=previous;return}renderAdmin();renderCatalog();notify('Reserva confirmada. Las fechas quedaron ocupadas.');
}
function cancelReservation(id) {
  const o=store.orders.find(x=>x.id===id);if(!o||o.status==='cancelada')return;
  if(!window.confirm('¿Cancelar la reserva o cotización '+id+'? Esta acción libera sus fechas si estaba confirmada.'))return;
  const previous=o.status;o.status='cancelada';if(!saveStore()){o.status=previous;return}renderAdmin();renderCatalog();notify('Solicitud cancelada. Se liberaron las fechas asociadas.');
}
function start() {
  document.body.addEventListener('click',ev=>{
    const nav=ev.target.closest('[data-go]');if(nav){ev.preventDefault();showView(nav.dataset.go);return}
    const item=ev.target.closest('[data-cart]');if(item){toggleCart(item.dataset.cart);return}
    const detail=ev.target.closest('[data-machine-detail]');if(detail){openMachineDetail(detail.dataset.machineDetail);return}
    const toggle=ev.target.closest('[data-toggle-status]');if(toggle){toggleStatus(toggle.dataset.toggleStatus);return}
    const confirm=ev.target.closest('[data-confirm-reservation]');if(confirm){confirmReservation(confirm.dataset.confirmReservation);return}
    const cancel=ev.target.closest('[data-cancel-reservation]');if(cancel){cancelReservation(cancel.dataset.cancelReservation);return}
  });
  ['#catalog-search','#catalog-type','#catalog-status'].forEach(sel=>$(sel).addEventListener(sel==='#catalog-search'?'input':'change',renderCatalog));
  ['#admin-search','#admin-type','#admin-brand','#admin-status'].forEach(sel=>$(sel).addEventListener(sel==='#admin-search'?'input':'change',renderAdmin));
  $$('input[name="client-type"]').forEach(el=>el.addEventListener('change',setCustomerFields));
  $('#cart-checkout').addEventListener('click',()=>showView('cotizar'));
  $('#rental-start').addEventListener('change',()=>{if($('#rental-end').value<$('#rental-start').value)$('#rental-end').value=$('#rental-start').value;$('#rental-end').min=$('#rental-start').value;updateQuote()});
  $('#rental-end').addEventListener('change',updateQuote);
  $('#booking-form').addEventListener('submit',submitBooking);
  $('#inventory-form').addEventListener('submit',submitInventory);
  $('#lookup-btn').addEventListener('click',lookupRequests);
  $('#lookup-rut').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();lookupRequests()}});
  $('#demo-approve').addEventListener('click',()=>simulatePayment('pago_aprobado'));
  $('#demo-reject').addEventListener('click',()=>simulatePayment('pago_rechazado'));
  $('#close-machine-detail').addEventListener('click',closeMachineDetail);
  $('#close-machine-detail-bottom').addEventListener('click',closeMachineDetail);
  $('#machine-detail-modal').addEventListener('click',ev=>{if(ev.target.id==='machine-detail-modal')closeMachineDetail()});
  setCustomerFields();showView(location.hash.slice(1)||'inicio');
}
start();
})();
