import { Fragment, useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const STEPS = ['Operación', 'Transporte', 'Fecha y hora', 'Confirmación']
const TYPES = [
  { value: 'ENTREGA', label: 'Entrega de producto', icon: '↓' },
  { value: 'RECOJO', label: 'Recogida de producto', icon: '↑' },
  { value: 'IMPORTACION', label: 'Importación', icon: '⇢' },
  { value: 'DEVOLUCION', label: 'Devolución', icon: '↺' },
]

function nextBusinessDay() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  while (date.getDay() === 0) date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10)
}

const emptyForm = () => ({ tipoCita: 'ENTREGA', fecha: nextBusinessDay(), hora: '', nombreProveedor: '', nit: '', numeroOrdenCompra: '', nombreResponsable: '', email: '', telefono: '', tipoTransporte: 'TRANSPORTADORA', nombreTransportadora: '', numeroGuia: '', conductorNombre: '', conductorCedula: '', placaVehiculo: '' })

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || body.success === false) throw new Error(body.message || `No fue posible completar la solicitud (${response.status}).`)
  return body.data ?? body
}

function App() {
  const [form, setForm] = useState(emptyForm)
  const [step, setStep] = useState(0)
  const [slots, setSlots] = useState([])
  const [availability, setAvailability] = useState('loading')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [loginForm, setLoginForm] = useState({ correo: '', contraseña: '' })
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginNotice, setLoginNotice] = useState(null)
  const [userPanelOpen, setUserPanelOpen] = useState(false)
  const [userForm, setUserForm] = useState({ nombreUsuario: '', correo: '', contraseña: '', tipoUsuario: 'VISUALIZADOR' })
  const [userList, setUserList] = useState([])
  const [userLoading, setUserLoading] = useState(false)
  const [userSaving, setUserSaving] = useState(false)
  const [userNotice, setUserNotice] = useState(null)
  const [adminView, setAdminView] = useState('dashboard')
  const [authUser, setAuthUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('citas-facil-session') || 'null') } catch { return null }
  })

  useEffect(() => {
    if (!authUser) {
      setAvailability('idle')
      setSlots([])
      return () => {}
    }
    let active = true
    setAvailability('loading')
    setSlots([])
    apiRequest(`/api/horarios/disponibles/${form.tipoCita}/${form.fecha}`)
      .then((data) => { if (active) { setSlots(data.horariosDisponibles || []); setAvailability('ready') } })
      .catch(() => { if (active) setAvailability('offline') })
    return () => { active = false }
  }, [form.tipoCita, form.fecha, refresh, authUser])

  const update = ({ target: { name, value } }) => {
    setForm((current) => ({ ...current, [name]: value }))
    setNotice(null)
  }

  const validate = () => {
    const names = [
      ['tipoCita', 'nombreProveedor', 'nit', 'numeroOrdenCompra', 'nombreResponsable', 'email', 'telefono'],
      form.tipoTransporte === 'TRANSPORTADORA' ? ['nombreTransportadora', 'numeroGuia'] : ['conductorNombre', 'conductorCedula', 'placaVehiculo'],
      ['fecha', 'hora'],
      [],
    ][step]
    const missing = names.find((name) => !form[name]?.trim())
    if (missing) {
      setNotice({ type: 'error', text: 'Completa los campos obligatorios para continuar.' })
      document.querySelector(`[name="${missing}"]`)?.focus()
      return false
    }
    if (step === 2 && availability !== 'ready') {
      setNotice({ type: 'error', text: 'Espera a que se consulte la disponibilidad del horario.' })
      return false
    }
    return true
  }

  const submit = async () => {
    setSubmitting(true)
    setNotice(null)
    const transporte = form.tipoTransporte === 'TRANSPORTADORA'
      ? { tipoTransporte: form.tipoTransporte, nombreTransportadora: form.nombreTransportadora, numeroGuia: form.numeroGuia }
      : { tipoTransporte: form.tipoTransporte, conductorNombre: form.conductorNombre, conductorCedula: form.conductorCedula, placaVehiculo: form.placaVehiculo }
    const payload = {
      tipoCita: form.tipoCita,
      proveedor: { nombreProveedor: form.nombreProveedor, nit: form.nit, numeroOrdenCompra: form.numeroOrdenCompra, responsable: { nombre: form.nombreResponsable, email: form.email, telefono: form.telefono } },
      transporte,
      fechaHora: `${form.fecha}T${form.hora}:00`,
    }
    try {
      const appointment = await apiRequest('/api/citas', { method: 'POST', body: JSON.stringify(payload) })
      setNotice({ type: 'success', text: `Solicitud recibida. Número de cita: ${appointment.id || 'registrada'}.` })
      setForm(emptyForm())
      setStep(0)
      setRefresh((value) => value + 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof TypeError ? 'No hay conexión con el servicio. Intenta nuevamente en unos minutos.' : error.message })
    } finally { setSubmitting(false) }
  }

  const continueStep = () => { if (validate()) { setNotice(null); setStep((value) => Math.min(value + 1, 3)) } }

  const login = async (event) => {
    event.preventDefault()
    setLoginLoading(true)
    setLoginNotice(null)
    try {
      const session = await apiRequest('/api/usuarios/login', { method: 'POST', body: JSON.stringify(loginForm) })
      if (!session.token || !session.rol) throw new Error('El servicio no devolvió una sesión válida.')
      const safeSession = { token: session.token, usuarioId: session.usuarioId, rol: session.rol }
      sessionStorage.setItem('citas-facil-session', JSON.stringify(safeSession))
      setAuthUser(safeSession)
      setLoginForm({ correo: '', contraseña: '' })
      setLoginNotice(null)
    } catch (error) {
      setLoginNotice({ type: 'error', text: error instanceof TypeError ? 'No hay conexión con el servicio de usuarios.' : error.message || 'No se pudo iniciar sesión. Revisa tus datos.' })
    } finally { setLoginLoading(false) }
  }

  const logout = () => {
    sessionStorage.removeItem('citas-facil-session')
    setAuthUser(null)
    setLoginNotice(null)
    setAdminView('dashboard')
  }

  const isAdmin = authUser?.rol?.toLocaleLowerCase('es') === 'administrador'

  const openUserPanel = async () => {
    setUserPanelOpen(true)
    setUserNotice(null)
    setUserLoading(true)
    try {
      const data = await apiRequest('/api/usuarios/listUsers', { headers: { Authorization: `Bearer ${authUser.token}` } })
      setUserList(data.usuarios || [])
    } catch (error) {
      setUserNotice({ type: 'error', text: error instanceof TypeError ? 'No se pudo conectar con el servicio de usuarios.' : error.message })
    } finally { setUserLoading(false) }
  }

  const createUser = async (event) => {
    event.preventDefault()
    setUserSaving(true)
    setUserNotice(null)
    try {
      await apiRequest('/api/usuarios/createUser', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authUser.token}` },
        body: JSON.stringify({
          informacionUsuarioRequest: { nombreUsuario: userForm.nombreUsuario, correo: userForm.correo, contraseña: userForm.contraseña },
          tipoUsuario: userForm.tipoUsuario,
        }),
      })
      setUserNotice({ type: 'success', text: `Se creó la cuenta para ${userForm.correo}.` })
      setUserForm({ nombreUsuario: '', correo: '', contraseña: '', tipoUsuario: 'VISUALIZADOR' })
      const data = await apiRequest('/api/usuarios/listUsers', { headers: { Authorization: `Bearer ${authUser.token}` } })
      setUserList(data.usuarios || [])
    } catch (error) {
      setUserNotice({ type: 'error', text: error instanceof TypeError ? 'No se pudo conectar con el servicio de usuarios.' : error.message })
    } finally { setUserSaving(false) }
  }

  if (authUser && isAdmin && adminView === 'dashboard') return <AdminDashboard onSchedule={() => setAdminView('schedule')} onAppointments={() => setAdminView('appointments')} openUserPanel={openUserPanel} closeUserPanel={() => setUserPanelOpen(false)} userPanelOpen={userPanelOpen} userProps={{ users: userList, loading: userLoading, saving: userSaving, notice: userNotice, form: userForm, setForm: setUserForm, submit: createUser }} authUser={authUser} logout={logout} />
  if (authUser && isAdmin && adminView === 'appointments') return <AdminAppointments token={authUser.token} onBack={() => setAdminView('dashboard')} onSchedule={() => setAdminView('schedule')} logout={logout} openUserPanel={openUserPanel} closeUserPanel={() => setUserPanelOpen(false)} userPanelOpen={userPanelOpen} userProps={{ users: userList, loading: userLoading, saving: userSaving, notice: userNotice, form: userForm, setForm: setUserForm, submit: createUser }} />

  if (!authUser) return <LoginGate login={login} form={loginForm} setForm={setLoginForm} loading={loginLoading} notice={loginNotice} />

  return (
    <main className="portal">
      <header className="topbar">
        <a className="brand" href="#inicio"><span className="brand-icon"><CalendarIcon /></span><span><b>Citas Fácil</b><small>GESTIÓN DE INGRESO</small></span></a>
        <div className="topbar-right"><span className="service-status"><i /> Sistema de citas</span>{isAdmin && <><button type="button" className="login-link user-manage-link" onClick={() => setAdminView('dashboard')}>Panel administrador</button><button type="button" className="login-link user-manage-link" onClick={openUserPanel}>Agregar usuario</button></>}<a href="#formulario">Solicitar cita <span>↗</span></a><div className="session-actions"><span className="role-badge">{authUser.rol}</span><button type="button" className="login-link" onClick={logout}>Cerrar sesión</button></div></div>
      </header>

      {userPanelOpen && <UserManagementDialog close={() => setUserPanelOpen(false)} users={userList} loading={userLoading} saving={userSaving} notice={userNotice} form={userForm} setForm={setUserForm} submit={createUser} />}

      <section className="hero" id="inicio">
        <div className="hero-overlay" />
        <div className="hero-content"><span className="hero-tag">PORTAL DE AGENDAMIENTO</span><h1>Programa tu operación<br />de forma <em>fácil y segura.</em></h1><p>Reserva tu espacio para entrega, recogida o importación de mercancía en la Zona Franca.</p><a className="hero-button" href="#formulario">Comenzar solicitud <span>↓</span></a></div>
        <div className="hero-location"><span>⌖</span> ZONA FRANCA · SERVICIOS LOGÍSTICOS</div>
      </section>

      <section className="workspace" id="formulario">
        <div className="workspace-title"><div><span className="eyebrow">AGENDA EN LÍNEA</span><h2>Solicitud de cita</h2><p>Completa los pasos para programar el ingreso de tu operación.</p></div><div className="hours-note"><span>◷</span><div><b>Lunes a sábado</b><small>Consulta horarios disponibles</small></div></div></div>
        <div className="booking-shell">
          <aside className="step-rail"><div className="rail-title">NUEVA SOLICITUD</div>{STEPS.map((label, index) => <div className={`rail-step ${step === index ? 'active' : ''} ${step > index ? 'done' : ''}`} key={label}><span className="rail-number">{step > index ? '✓' : `0${index + 1}`}</span><span><b>{label}</b><small>{['Tipo y proveedor', 'Datos del vehículo', 'Selecciona un espacio', 'Revisa y envía'][index]}</small></span></div>)}<div className="rail-help"><span>¿Necesitas ayuda?</span><b>Ten tus datos a mano</b><small>Prepara tu NIT, orden de compra y la información del transporte.</small></div></aside>
          <form className="booking-card" onSubmit={(event) => { event.preventDefault(); if (step < 3) continueStep(); else submit() }}>
            <div className="card-heading"><div><span className="step-caption">PASO 0{step + 1} DE 04</span><h3>{['Información de la operación', 'Información del transporte', 'Fecha y horario', 'Revisa tu solicitud'][step]}</h3></div><span className="required">* Obligatorio</span></div>

            {step === 0 && <div className="step-content">
              <label className="label">Tipo de operación <b>*</b></label><div className="operation-options">{TYPES.map((type) => <button type="button" className={`operation-choice ${form.tipoCita === type.value ? 'selected' : ''}`} key={type.value} onClick={() => { setForm((current) => ({ ...current, tipoCita: type.value, hora: '' })); setNotice(null) }}><span className="operation-icon">{type.icon}</span><b>{type.label}</b><i>{form.tipoCita === type.value ? '✓' : ''}</i></button>)}</div>
              <div className="form-section-title">INFORMACIÓN DEL PROVEEDOR</div>
              <label className="field"><span>Nombre o razón social <b>*</b></span><input name="nombreProveedor" value={form.nombreProveedor} onChange={update} maxLength="200" placeholder="Nombre de la empresa" required /></label>
              <div className="field-grid"><label className="field"><span>NIT <b>*</b></span><input name="nit" value={form.nit} onChange={update} maxLength="50" placeholder="Número de identificación" required /></label><label className="field"><span>Orden de compra <b>*</b></span><input name="numeroOrdenCompra" value={form.numeroOrdenCompra} onChange={update} maxLength="100" placeholder="Número de orden" required /></label></div>
              <div className="form-section-title">PERSONA RESPONSABLE</div><div className="field-grid"><label className="field"><span>Nombre completo <b>*</b></span><input name="nombreResponsable" value={form.nombreResponsable} onChange={update} maxLength="100" placeholder="Nombre y apellido" required /></label><label className="field"><span>Teléfono <b>*</b></span><input name="telefono" type="tel" value={form.telefono} onChange={update} maxLength="20" placeholder="Teléfono de contacto" required /></label></div><label className="field"><span>Correo electrónico <b>*</b></span><input name="email" type="email" value={form.email} onChange={update} maxLength="100" placeholder="nombre@empresa.com" required /></label>
            </div>}

            {step === 1 && <div className="step-content"><label className="label">Modalidad de transporte <b>*</b></label><div className="transport-switch"><button type="button" className={form.tipoTransporte === 'TRANSPORTADORA' ? 'selected' : ''} onClick={() => setForm((current) => ({ ...current, tipoTransporte: 'TRANSPORTADORA' }))}>Transportadora</button><button type="button" className={form.tipoTransporte === 'PARTICULAR' ? 'selected' : ''} onClick={() => setForm((current) => ({ ...current, tipoTransporte: 'PARTICULAR' }))}>Vehículo particular</button></div>{form.tipoTransporte === 'TRANSPORTADORA' ? <div className="field-grid"><label className="field"><span>Nombre de transportadora <b>*</b></span><input name="nombreTransportadora" value={form.nombreTransportadora} onChange={update} maxLength="200" placeholder="Empresa transportadora" required /></label><label className="field"><span>Número de guía <b>*</b></span><input name="numeroGuia" value={form.numeroGuia} onChange={update} maxLength="100" placeholder="Número de seguimiento" required /></label></div> : <><div className="field-grid"><label className="field"><span>Nombre del conductor <b>*</b></span><input name="conductorNombre" value={form.conductorNombre} onChange={update} maxLength="100" required /></label><label className="field"><span>Cédula del conductor <b>*</b></span><input name="conductorCedula" value={form.conductorCedula} onChange={update} maxLength="20" required /></label></div><label className="field"><span>Placa del vehículo <b>*</b></span><input name="placaVehiculo" value={form.placaVehiculo} onChange={update} maxLength="10" placeholder="ABC 123" required /></label></>}</div>}

            {step === 2 && <div className="step-content"><div className="calendar-intro"><span className="calendar-icon">▦</span><div><b>Elige el día y la hora</b><small>Los espacios se consultan según la disponibilidad del sistema.</small></div></div><label className="field date-field"><span>Fecha de la operación <b>*</b></span><input name="fecha" type="date" min={nextBusinessDay()} value={form.fecha} onChange={(event) => { setForm((current) => ({ ...current, fecha: event.target.value, hora: '' })); setNotice(null) }} required /></label><div className="label slot-label">Horarios disponibles <b>*</b></div>{availability === 'loading' ? <div className="availability-message">Consultando horarios disponibles…</div> : availability === 'offline' ? <div className="availability-message error">No se pudo conectar con el servicio de horarios. Intenta de nuevo.</div> : slots.length ? <div className="slot-grid">{slots.map((slot) => { const hour = `${String(slot.hora).padStart(2, '0')}:00`; return <button type="button" key={hour} className={`slot ${form.hora === hour ? 'selected' : ''}`} onClick={() => { setForm((current) => ({ ...current, hora: hour })); setNotice(null) }}>{slot.horaFormateada || hour}</button> })}</div> : <div className="availability-message">No hay horarios disponibles para esta fecha. Prueba otro día.</div>}</div>}

            {step === 3 && <div className="step-content review-content"><div className="review-banner"><span>✓</span><div><b>Verifica que todo esté correcto</b><small>Tu solicitud quedará pendiente de confirmación.</small></div></div><Review title="Operación" rows={[["Tipo", TYPES.find((type) => type.value === form.tipoCita)?.label], ["Fecha", form.fecha], ["Horario", form.hora]]} /><Review title="Proveedor y responsable" rows={[["Empresa", form.nombreProveedor], ["NIT", form.nit], ["Orden de compra", form.numeroOrdenCompra], ["Responsable", form.nombreResponsable], ["Correo", form.email], ["Teléfono", form.telefono]]} /><Review title="Transporte" rows={form.tipoTransporte === 'TRANSPORTADORA' ? [["Modalidad", "Transportadora"], ["Empresa", form.nombreTransportadora], ["Guía", form.numeroGuia]] : [["Modalidad", "Vehículo particular"], ["Conductor", form.conductorNombre], ["Cédula", form.conductorCedula], ["Placa", form.placaVehiculo]]} /></div>}

            {notice && <div className={`form-notice ${notice.type}`} role="status">{notice.type === 'success' ? '✓' : '!'} <span>{notice.text}</span></div>}
            <div className="form-actions">{step > 0 ? <button type="button" className="back-button" onClick={() => { setStep((value) => value - 1); setNotice(null) }}>← Anterior</button> : <span className="secure-note">▣ Tus datos se usan para gestionar la cita.</span>}{step < 3 ? <button type="submit" className="next-button">Continuar <span>→</span></button> : <button type="submit" className="next-button" disabled={submitting}>{submitting ? 'Enviando…' : 'Enviar solicitud'} <span>✓</span></button>}</div>
          </form>
        </div>
      </section>
      <footer className="footer"><a className="brand" href="#inicio"><span className="brand-icon"><CalendarIcon /></span><span><b>Citas Fácil</b><small>GESTIÓN DE INGRESO</small></span></a><span>Atención organizada para cada operación.</span><span>© {new Date().getFullYear()} Citas Fácil</span></footer>
    </main>
  )
}

function UserManagementDialog({ close, users, loading, saving, notice, form, setForm, submit }) {
  return <div className="user-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><section className="user-dialog" role="dialog" aria-modal="true" aria-labelledby="users-title"><button type="button" className="login-close" onClick={close} aria-label="Cerrar">×</button><span className="eyebrow">ADMINISTRACIÓN</span><h2 id="users-title">Agregar usuario</h2><p>Crea una cuenta para una persona que necesite acceder al portal.</p><form onSubmit={submit}><label className="field"><span>Nombre completo</span><input value={form.nombreUsuario} onChange={(event) => setForm((current) => ({ ...current, nombreUsuario: event.target.value }))} minLength="3" maxLength="50" autoComplete="name" required /></label><label className="field"><span>Correo electrónico</span><input type="email" value={form.correo} onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))} autoComplete="email" required /></label><label className="field"><span>Contraseña temporal</span><input type="password" value={form.contraseña} onChange={(event) => setForm((current) => ({ ...current, contraseña: event.target.value }))} minLength="8" autoComplete="new-password" required /><small className="user-hint">Mínimo 8 caracteres, una mayúscula y un número.</small></label><label className="field"><span>Perfil</span><select value={form.tipoUsuario} onChange={(event) => setForm((current) => ({ ...current, tipoUsuario: event.target.value }))}><option value="VISUALIZADOR">Visualizador</option><option value="ADMINISTRADOR">Administrador</option></select></label>{notice && <div className={`form-notice ${notice.type}`} role="status">{notice.type === 'success' ? '✓' : '!'} <span>{notice.text}</span></div>}<button type="submit" className="login-submit" disabled={saving}>{saving ? 'Creando…' : 'Crear usuario'} <span>→</span></button></form><div className="user-list-heading">Usuarios registrados <span>{users.length}</span></div>{loading ? <div className="user-list-empty">Cargando usuarios…</div> : users.length ? <ul className="user-list">{users.map((user) => <li key={user.id || user.correo}><span><b>{user.nombre}</b><small>{user.correo}</small></span><em>{user.tipoUsuario === 'ADMINISTRADOR' ? 'Administrador' : 'Visualizador'}{user.cuentaActiva === false ? ' · Inactivo' : ''}</em></li>)}</ul> : <div className="user-list-empty">No se encontraron usuarios.</div>}</section></div>
}

function LoginGate({ login, form, setForm, loading, notice }) {
  return <main className="login-gate"><header className="gate-header"><a className="brand" href="#inicio"><span className="brand-icon"><CalendarIcon /></span><span><b>Citas Fácil</b><small>GESTIÓN DE INGRESO</small></span></a><span className="gate-secure"><i /> Acceso al portal</span></header><section className="gate-layout"><div className="gate-visual"><div className="gate-photo"/><div className="gate-photo-shade"/><div className="gate-copy"><span className="hero-tag">PORTAL DE OPERACIONES</span><h1>Todo empieza<br />con una <em>cita.</em></h1><p>Gestiona las operaciones de ingreso y logística desde un solo lugar.</p></div><div className="hero-location"><span>⌖</span> ZONA FRANCA · SERVICIOS LOGÍSTICOS</div></div><section className="gate-card" aria-labelledby="login-title"><span className="login-emblem"><CalendarIcon /></span><span className="eyebrow">BIENVENIDO</span><h2 id="login-title">Iniciar sesión</h2><p>Ingresa con tu cuenta para continuar al portal.</p><form onSubmit={login}><label className="field"><span>Correo electrónico</span><input type="email" name="correo" autoComplete="username" value={form.correo} onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))} placeholder="nombre@empresa.com" required /></label><label className="field"><span>Contraseña</span><input type="password" name="contraseña" autoComplete="current-password" value={form.contraseña} onChange={(event) => setForm((current) => ({ ...current, contraseña: event.target.value }))} placeholder="Ingresa tu contraseña" required /></label>{notice && <div className={`form-notice ${notice.type}`} role="status">! <span>{notice.text}</span></div>}<button type="submit" className="login-submit" disabled={loading}>{loading ? 'Verificando…' : 'Ingresar'} <span>→</span></button></form><small className="login-footnote">Acceso para administradores y visualizadores.</small></section></section><footer className="gate-footer"><span>© {new Date().getFullYear()} Citas Fácil</span><span>Acceso seguro para gestión de citas</span></footer></main>
}

function Review({ title, rows }) { return <section className="review-section"><h4>{title}</h4><dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl></section> }

function AdminDashboard({ onSchedule, onAppointments, openUserPanel, closeUserPanel, userPanelOpen, userProps, authUser, logout }) {
  return <main className="admin-shell"><header className="topbar"><a className="brand" href="#admin"><span className="brand-icon"><CalendarIcon /></span><span><b>Citas Fácil</b><small>ADMINISTRACIÓN</small></span></a><div className="topbar-right"><span className="role-badge">{authUser.rol}</span><button type="button" className="login-link user-manage-link" onClick={openUserPanel}>Agregar usuario</button><button type="button" className="login-link" onClick={logout}>Cerrar sesión</button></div></header><section className="admin-welcome"><span className="eyebrow">PANEL DE CONTROL</span><h1>Gestión de citas</h1><p>Administra las solicitudes recibidas y programa citas para las operaciones.</p><div className="admin-actions"><button type="button" className="admin-action-card" onClick={onSchedule}><span className="admin-action-icon">＋</span><span><b>Agendar una cita</b><small>Registra una cita desde el portal de agendamiento.</small></span><i>→</i></button><button type="button" className="admin-action-card" onClick={onAppointments}><span className="admin-action-icon">▤</span><span><b>Visualizar citas</b><small>Consulta solicitudes, estados y horarios programados.</small></span><i>→</i></button></div></section>{userPanelOpen && <UserManagementDialog close={closeUserPanel} {...userProps} />}</main>
}

const APPOINTMENT_TABS = [
  { key: 'pending', label: 'Pendientes' },
  { key: 'today', label: 'Citas de hoy' },
  { key: 'approved', label: 'Aprobadas' },
  { key: 'rejected', label: 'Rechazadas' },
]
function todayInBogota() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date()) }
function formatAppointmentDate(value) { return value ? new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' }) : 'Fecha sin definir' }

function AdminAppointments({ token, onBack, onSchedule, logout, openUserPanel, closeUserPanel, userPanelOpen, userProps }) {
  const [activeTab, setActiveTab] = useState('pending')
  const [items, setItems] = useState({ pending: [], today: [], approved: [], rejected: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState('')
  const [reload, setReload] = useState(0)
  const headers = useMemo(() => ({ Authorization: 'Bearer ' + token }), [token])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      apiRequest('/api/citas/pendientes', { headers }),
      apiRequest('/api/citas/fecha/' + todayInBogota(), { headers }),
      apiRequest('/api/citas/confirmadas', { headers }),
      apiRequest('/api/citas/estado/RECHAZADA', { headers }),
    ]).then(([pending, today, approved, rejected]) => {
      if (active) setItems({ pending, today, approved, rejected })
    }).catch((err) => { if (active) setError(err instanceof TypeError ? 'No se pudo conectar con el servicio de citas.' : err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [headers, reload])

  const refresh = () => setReload((value) => value + 1)
  const updateStatus = async (appointment, action, payload) => {
    setNotice(null)
    try {
      await apiRequest('/api/citas/' + encodeURIComponent(appointment.id) + '/' + action, { method: 'PUT', headers, body: JSON.stringify(payload) })
      setNotice({ type: 'success', text: action === 'confirmar' ? 'La cita fue aprobada.' : 'La solicitud fue rechazada.' })
      setRejecting(null)
      setRejectReason('')
      refresh()
    } catch (err) { setNotice({ type: 'error', text: err instanceof TypeError ? 'No se pudo conectar con el servicio de citas.' : err.message }) }
  }
  const openEdit = async (appointment) => {
    setDetailsLoading(appointment.id)
    setNotice(null)
    try { setEditing(await apiRequest('/api/citas/' + encodeURIComponent(appointment.id), { headers })) }
    catch (err) { setNotice({ type: 'error', text: err instanceof TypeError ? 'No se pudo conectar con el servicio de citas.' : err.message }) }
    finally { setDetailsLoading('') }
  }
  const saveEdit = async (event, form) => {
    event.preventDefault()
    setSaving(true)
    setNotice(null)
    const transport = form.tipoTransporte === 'TRANSPORTADORA'
      ? { tipoTransporte: form.tipoTransporte, nombreTransportadora: form.nombreTransportadora, numeroGuia: form.numeroGuia }
      : { tipoTransporte: form.tipoTransporte, conductorNombre: form.conductorNombre, conductorCedula: form.conductorCedula, placaVehiculo: form.placaVehiculo }
    try {
      if (form.auxiliarNombre && form.auxiliarCedula) transport.auxiliar = { nombre: form.auxiliarNombre, cedula: form.auxiliarCedula }
      const payload = { tipoCita: form.tipoCita, proveedor: { nombreProveedor: form.nombreProveedor, nit: form.nit, numeroOrdenCompra: form.numeroOrdenCompra, responsable: { nombre: form.nombreResponsable, email: form.email, telefono: form.telefono } }, transporte: transport, fechaHora: form.fecha + 'T' + form.hora + ':00' }
      await apiRequest('/api/citas/' + encodeURIComponent(editing.id), { method: 'PUT', headers, body: JSON.stringify(payload) })
      setEditing(null)
      setNotice({ type: 'success', text: 'Los datos de la cita se actualizaron correctamente.' })
      refresh()
    } catch (err) { setNotice({ type: 'error', text: err instanceof TypeError ? 'No se pudo conectar con el servicio de citas.' : err.message }) }
    finally { setSaving(false) }
  }

  const shownItems = items[activeTab] || []
  return <main className="admin-shell"><header className="topbar"><a className="brand" href="#admin"><span className="brand-icon"><CalendarIcon /></span><span><b>Citas Fácil</b><small>ADMINISTRACIÓN</small></span></a><div className="topbar-right"><button type="button" className="login-link user-manage-link" onClick={onSchedule}>Agendar una cita</button><button type="button" className="login-link user-manage-link" onClick={openUserPanel}>Agregar usuario</button><button type="button" className="login-link" onClick={logout}>Cerrar sesión</button></div></header><section className="admin-content"><button type="button" className="admin-back" onClick={onBack}>← Panel administrador</button><div className="appointments-banner"><img src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=85" alt="Pasillo de una bodega logística" /><div className="appointments-banner-shade"/><div className="appointments-banner-copy"><span>OPERACIÓN LOGÍSTICA</span><b>Seguimiento de citas</b><small>Organiza solicitudes y facilita el control de ingreso.</small></div></div><div className="admin-title-row"><div><span className="eyebrow">GESTIÓN OPERATIVA</span><h1>Solicitudes y citas</h1><p>Revisa los requerimientos recibidos, aprueba o rechaza solicitudes y actualiza los datos cuando sea necesario.</p></div><button type="button" className="next-button" onClick={onSchedule}>＋ Agendar una cita</button></div><section className="review-flow" aria-labelledby="review-flow-title"><div><span className="eyebrow">GUÍA RÁPIDA</span><h2 id="review-flow-title">Flujo de revisión</h2></div><ol><li><b>Revisa</b><span>los datos del proveedor y la operación.</span></li><li><b>Decide</b><span>aprueba o registra el motivo del rechazo.</span></li><li><b>Actualiza</b><span>edita la cita si requiere correcciones.</span></li></ol></section><div className="appointment-tabs" role="tablist">{APPOINTMENT_TABS.map((tab) => <button type="button" role="tab" aria-selected={activeTab === tab.key} className={activeTab === tab.key ? 'active' : ''} onClick={() => { setActiveTab(tab.key); setNotice(null) }} key={tab.key}>{tab.label}<span>{items[tab.key].length}</span></button>)}</div>{notice && <div className={'form-notice ' + notice.type} role="status">{notice.type === 'success' ? '✓' : '!'} <span>{notice.text}</span></div>}{error && <div className="form-notice error" role="alert">! <span>{error}</span> <button type="button" onClick={refresh}>Reintentar</button></div>}{loading ? <div className="admin-empty">Cargando citas…</div> : shownItems.length ? <div className="appointment-table-wrap"><table className="appointment-table"><caption className="sr-only">Citas en la categoría seleccionada</caption><thead><tr><th scope="col">Proveedor y operación</th><th scope="col">Fecha y hora</th><th scope="col">Estado</th><th scope="col">Solicitud</th><th scope="col">Acciones</th></tr></thead><tbody>{shownItems.map((item) => <Fragment key={item.id}><tr><td><div className="table-provider"><b>{item.nombreProveedor || 'Proveedor'}</b><span>{item.tipoCitaDescripcion || item.tipoCita} · NIT {item.nit || '—'}</span></div></td><td>{formatAppointmentDate(item.fechaHora)}</td><td><span className={'appointment-status status-' + item.estado?.toLowerCase()}>{item.estadoDescripcion || item.estado}</span></td><td>{item.id?.slice(0, 8) || '—'}</td><td><div className="appointment-actions">{item.estado === 'PENDIENTE' && <><button type="button" className="approve-button" onClick={() => updateStatus(item, 'confirmar', { observaciones: 'Aprobada por administración' })}>Aprobar</button><button type="button" className="reject-button" onClick={() => { setRejecting(item); setRejectReason('') }}>Rechazar</button></>}{item.estado !== 'RECHAZADA' && item.estado !== 'CANCELADA' && <button type="button" className="edit-button" disabled={detailsLoading === item.id} onClick={() => openEdit(item)}>{detailsLoading === item.id ? 'Abriendo…' : 'Ver / editar'}</button>}</div></td></tr>{rejecting?.id === item.id && <tr className="reject-row"><td colSpan="5"><form className="reject-inline" onSubmit={(event) => { event.preventDefault(); updateStatus(item, 'rechazar', { motivoRechazo: rejectReason }) }}><label>Motivo de rechazo<input value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} maxLength="500" required placeholder="Explica el motivo para dejarlo registrado" /></label><button type="button" className="edit-button" onClick={() => setRejecting(null)}>Cancelar</button><button type="submit" className="reject-button">Confirmar rechazo</button></form></td></tr>}</Fragment>)}</tbody></table></div> : <div className="admin-empty"><span>✓</span><b>No hay citas en esta sección</b><small>Cuando existan solicitudes, aparecerán aquí.</small></div>}</section>{editing && <EditAppointmentDialog appointment={editing} close={() => setEditing(null)} saving={saving} save={saveEdit} />}{userPanelOpen && <UserManagementDialog close={closeUserPanel} {...userProps} />}</main>
}

function EditAppointmentDialog({ appointment, close, saving, save }) {
  const provider = appointment.proveedor || {}
  const contact = provider.responsable || {}
  const transport = appointment.transporte || {}
  const [form, setForm] = useState({ tipoCita: appointment.tipoCita, nombreProveedor: provider.nombreProveedor || '', nit: provider.nit || '', numeroOrdenCompra: provider.numeroOrdenCompra || '', nombreResponsable: contact.nombre || '', email: contact.email || '', telefono: contact.telefono || '', tipoTransporte: transport.tipoTransporte || 'TRANSPORTADORA', nombreTransportadora: transport.nombreTransportadora || '', numeroGuia: transport.numeroGuia || '', conductorNombre: transport.conductorNombre || '', conductorCedula: transport.conductorCedula || '', placaVehiculo: transport.placaVehiculo || '', auxiliarNombre: transport.auxiliarNombre || '', auxiliarCedula: transport.auxiliarCedula || '', fecha: appointment.fechaHora?.slice(0, 10) || '', hora: appointment.fechaHora?.slice(11, 16) || '' })
  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }))
  return <div className="user-backdrop"><section className="user-dialog edit-appointment-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-appointment-title"><button type="button" className="login-close" onClick={close} aria-label="Cerrar">×</button><span className="eyebrow">CITA {appointment.id?.slice(0, 8)}</span><h2 id="edit-appointment-title">Ver y editar cita</h2><p>Estado actual: {appointment.estadoDescripcion || appointment.estado}. Puedes modificar solicitudes pendientes o aprobadas.</p><form onSubmit={(event) => save(event, form)}><label className="field"><span>Tipo de operación</span><select value={form.tipoCita} onChange={(event) => set('tipoCita', event.target.value)}>{TYPES.map((type) => <option value={type.value} key={type.value}>{type.label}</option>)}</select></label><div className="field-grid"><label className="field"><span>Proveedor</span><input value={form.nombreProveedor} onChange={(event) => set('nombreProveedor', event.target.value)} required /></label><label className="field"><span>NIT</span><input value={form.nit} onChange={(event) => set('nit', event.target.value)} required /></label></div><div className="field-grid"><label className="field"><span>Orden de compra</span><input value={form.numeroOrdenCompra} onChange={(event) => set('numeroOrdenCompra', event.target.value)} required /></label><label className="field"><span>Responsable</span><input value={form.nombreResponsable} onChange={(event) => set('nombreResponsable', event.target.value)} required /></label></div><div className="field-grid"><label className="field"><span>Correo</span><input type="email" value={form.email} onChange={(event) => set('email', event.target.value)} required /></label><label className="field"><span>Teléfono</span><input value={form.telefono} onChange={(event) => set('telefono', event.target.value)} required /></label></div><div className="field-grid"><label className="field"><span>Fecha</span><input type="date" min={todayInBogota()} value={form.fecha} onChange={(event) => set('fecha', event.target.value)} required /></label><label className="field"><span>Hora</span><input type="time" value={form.hora} onChange={(event) => set('hora', event.target.value)} required /></label></div><label className="field"><span>Modalidad de transporte</span><select value={form.tipoTransporte} onChange={(event) => set('tipoTransporte', event.target.value)}><option value="TRANSPORTADORA">Transportadora</option><option value="PARTICULAR">Vehículo particular</option></select></label>{form.tipoTransporte === 'TRANSPORTADORA' ? <div className="field-grid"><label className="field"><span>Transportadora</span><input value={form.nombreTransportadora} onChange={(event) => set('nombreTransportadora', event.target.value)} required /></label><label className="field"><span>Número de guía</span><input value={form.numeroGuia} onChange={(event) => set('numeroGuia', event.target.value)} required /></label></div> : <div className="field-grid"><label className="field"><span>Conductor</span><input value={form.conductorNombre} onChange={(event) => set('conductorNombre', event.target.value)} required /></label><label className="field"><span>Cédula del conductor</span><input value={form.conductorCedula} onChange={(event) => set('conductorCedula', event.target.value)} required /></label><label className="field"><span>Placa</span><input value={form.placaVehiculo} onChange={(event) => set('placaVehiculo', event.target.value)} required /></label></div>}<div className="field-grid"><label className="field"><span>Auxiliar (opcional)</span><input value={form.auxiliarNombre} onChange={(event) => set('auxiliarNombre', event.target.value)} /></label><label className="field"><span>Cédula del auxiliar</span><input value={form.auxiliarCedula} onChange={(event) => set('auxiliarCedula', event.target.value)} /></label></div><div className="modal-actions"><button type="button" className="back-button" onClick={close}>Cancelar</button><button type="submit" className="next-button" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</button></div></form></section></div>
}
function CalendarIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.8"/><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg> }

export default App
