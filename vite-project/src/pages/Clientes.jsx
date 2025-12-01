import React, { useState, useMemo, useEffect } from 'react'
import { useStore } from '../context/StoreContext'
import { exportFiadosPDF } from '../utils/fiadosPdfExport'

export default function Clientes(){
  // Safely get store data
  const store = useStore()
  const sales = (store && store.sales) || []
  const fiados = (store && store.fiados) || []
  const actions = (store && store.actions) || {}
  const company = (store && store.company) || {}
  const bankAccounts = (store && store.bankAccounts) || []
  
  const [vistaActiva, setVistaActiva] = useState('fiado')
  const [toast, setToast] = useState(null)
  const [editingClientIndex, setEditingClientIndex] = useState(null)
  const [editingClient, setEditingClient] = useState(null)
  const [nuevoCliente, setNuevoCliente] = useState({
    nombre: "",
    dni: "",
    telefono: "",
    direccion: "",
    limite: "",
    deuda: 0,
    movimientos: []
  })
  const [tab, setTab] = useState('movimientos')

  // Extraer clientes desde sales
  const clientesDeVentas = useMemo(() => {
    const map = new Map()
    try {
      (sales || []).forEach(s => {
        let nombre = ''
        let telefono = ''
        let dni = ''
        let direccion = ''
        const fecha = s.date || null
        if (s.clienteContacto) {
          const cc = s.clienteContacto
          nombre = cc.nombre || ''
          if (cc.mode === 'phone') telefono = cc.value || ''
          else if (cc.mode === 'both') { telefono = (cc.value && cc.value.telefono) ? cc.value.telefono : '' }
        } else if (s.clienteFiado) {
          nombre = typeof s.clienteFiado === 'string' ? s.clienteFiado : (s.clienteFiado && s.clienteFiado.nombre ? s.clienteFiado.nombre : '')
        }
        nombre = (nombre || '').toString().trim()
        telefono = (telefono || '').toString().trim()
        dni = (s.clienteDNI || s.dni || '').toString().trim()
        direccion = (s.clienteDireccion || s.direccion || '').toString().trim()

        if (!nombre && !telefono) return

        const key = dni || telefono || nombre.toLowerCase()
        const existing = map.get(key)
        if (!existing) {
          map.set(key, { nombre, telefono, dni, direccion, fechaUltimaCompra: fecha })
        } else {
          if (fecha && new Date(fecha) > new Date(existing.fechaUltimaCompra || 0)) existing.fechaUltimaCompra = fecha
          if (!existing.dni && dni) existing.dni = dni
          if (!existing.telefono && telefono) existing.telefono = telefono
          if (!existing.direccion && direccion) existing.direccion = direccion
        }
      })
    } catch (e) {
      console.error('Error extracting sales clients:', e)
    }
    return Array.from(map.values()).map(c=> ({ ...c }))
  }, [sales])

  // Clasificar clientes: fiados con deuda vs al día
  const { clientesConFiado, clientesAlDia } = useMemo(()=>{
    const conDeuda = []
    const alDia = []

    const calcularPendiente = (cliente) => {
      const movimientos = cliente.movimientos || []
      const totalDebt = movimientos.reduce((s,m)=> s + Number(m.amount || 0), 0)
      const totalPaid = movimientos.reduce((s,m)=> s + ((m.payments||[]).reduce((sp,pp)=> sp + Number(pp.amount||0),0)), 0)
      return Math.max(0, totalDebt - totalPaid)
    }

    try {
      (fiados || []).forEach(c => {
        const pendiente = calcularPendiente(c)
        if (pendiente > 0) conDeuda.push(c)
        else alDia.push({ ...c, tipo: 'ex-fiado' })
      })

      (clientesDeVentas || []).forEach(cv => {
        const existe = alDia.some(a => (a.dni && cv.dni && String(a.dni) === String(cv.dni)) || (a.telefono && cv.telefono && String(a.telefono) === String(cv.telefono)))
          || conDeuda.some(a => (a.dni && cv.dni && String(a.dni) === String(cv.dni)) || (a.telefono && cv.telefono && String(a.telefono) === String(cv.telefono)))
        if (!existe) alDia.push({ ...cv, tipo: 'venta' })
      })
    } catch (e) {
      console.error('Error classifying clients:', e)
    }

    return { clientesConFiado: conDeuda, clientesAlDia: alDia }
  }, [fiados, clientesDeVentas])

  // Memoized totals
  const clientsWithTotals = useMemo(()=>{
    try {
      return clientesConFiado.map(c => {
        const movimientos = c.movimientos || []
        const totalDebt = movimientos.reduce((s,m)=> s + Number(m.amount || 0), 0)
        const totalPaid = movimientos.reduce((s,m)=> s + ((m.payments||[]).reduce((sp,pp)=> sp + Number(pp.amount||0),0)), 0)
        const pending = Math.max(0, totalDebt - totalPaid)
        const percent = totalDebt > 0 ? Math.round((totalPaid / totalDebt) * 100) : 0
        return { ...c, totals: { totalDebt, totalPaid, pending, percent } }
      })
    } catch (e) {
      console.error('Error computing totals:', e)
      return []
    }
  }, [clientesConFiado])

  const totalsGlobal = useMemo(()=>{
    const totalDebt = clientsWithTotals.reduce((s,c)=> s + c.totals.totalDebt, 0)
    const totalPaid = clientsWithTotals.reduce((s,c)=> s + c.totals.totalPaid, 0)
    return { totalDebt, totalPaid }
  }, [clientsWithTotals])

  // Convertir cliente de ventas a fiado
  const convertirEnFiado = (clienteVenta) => {
    if (!clienteVenta || typeof actions.addFiadoClient !== 'function') {
      setToast({ type: 'error', text: 'No se puede convertir el cliente' })
      return
    }
    const nuevo = {
      id: Date.now(),
      nombre: clienteVenta.nombre || 'Cliente',
      dni: clienteVenta.dni || '',
      telefono: clienteVenta.telefono || '',
      direccion: clienteVenta.direccion || '',
      limite: 0,
      deuda: 0,
      movimientos: []
    }
    try{
      actions.addFiadoClient(nuevo)
      setToast({ type: 'success', text: 'Cliente convertido a fiado' })
      setTimeout(() => setVistaActiva('fiado'), 1500)
    }catch(e){
      console.error('Error converting client:', e)
      setToast({ type: 'error', text: 'Error al convertir cliente' })
    }
  }

  // Agregar cliente
  const handleChange = (e) => {
    setNuevoCliente({ ...nuevoCliente, [e.target.name]: e.target.value });
  };

  const agregarCliente = (e) => {
    e.preventDefault();
    if (!nuevoCliente.nombre || !nuevoCliente.dni || !nuevoCliente.telefono)
      return setToast({ type: 'warning', text: 'Completa los campos obligatorios' });

    if (typeof actions.addFiadoClient !== 'function') {
      setToast({ type: 'error', text: 'Acciones no disponibles' });
      return;
    }

    const toAdd = { 
      ...nuevoCliente, 
      id: Date.now(), 
      deuda: Number(nuevoCliente.deuda || 0), 
      movimientos: nuevoCliente.movimientos || [] 
    }
    try {
      actions.addFiadoClient(toAdd)
      setNuevoCliente({ nombre: "", dni: "", telefono: "", direccion: "", limite: "", deuda: 0, movimientos: [] });
      setToast({ type: 'success', text: 'Cliente agregado' })
    } catch (e) {
      console.error('Error adding client:', e)
      setToast({ type: 'error', text: 'Error al agregar cliente' })
    }
  };

  // Editar cliente
  const openEditClient = (index) => {
    setEditingClientIndex(index)
    setEditingClient(JSON.parse(JSON.stringify(clientesConFiado[index] || {})))
  }

  const saveEditedClient = () => {
    if (editingClientIndex == null || !clientesConFiado[editingClientIndex]) return
    const client = clientesConFiado[editingClientIndex]
    try {
      if (typeof actions.updateFiadoClient === 'function') {
        actions.updateFiadoClient(client.id, editingClient)
      }
      setEditingClientIndex(null)
      setEditingClient(null)
      setToast({ type: 'success', text: 'Cliente actualizado' })
    } catch (e) {
      console.error('Error updating client:', e)
      setToast({ type: 'error', text: 'Error al actualizar cliente' })
    }
  }

  const eliminarCliente = (index) => {
    const client = clientesConFiado[index]
    if (!client || typeof actions.removeFiadoClient !== 'function') return
    if (window.confirm("¿Seguro que deseas eliminar este cliente?")) {
      try {
        actions.removeFiadoClient(client.id)
        setToast({ type: 'success', text: 'Cliente eliminado' })
      } catch (e) {
        console.error('Error removing client:', e)
        setToast({ type: 'error', text: 'Error al eliminar cliente' })
      }
    }
  };

  const exportFiadoPDF = async (index)=>{
    const client = clientesConFiado[index]
    if(!client) return setToast({ type: 'error', text: 'Cliente no encontrado' })
    try {
      await exportFiadosPDF(client, client.movimientos || [], { company: company || {}, sales: sales || [] })
      setToast({ type: 'success', text: 'PDF descargado exitosamente' })
    } catch (error) {
      setToast({ type: 'error', text: 'Error al generar PDF' })
      console.error('Error exporting PDF:', error)
    }
  }

  // Auto-hide toast
  useEffect(()=>{
    if(!toast) return
    const t = setTimeout(()=> setToast(null), 3500)
    return ()=> clearTimeout(t)
  }, [toast])

  return (
    <div className="p-6">
      <h2 className="text-2xl font-bold mb-4">Gestión de Clientes</h2>

      <div style={{ display:'flex', gap:8, borderBottom: '1px solid #eee', paddingBottom: 12, marginBottom: 12 }}>
        <button onClick={()=>setVistaActiva('fiado')} style={{ padding: '8px 16px', fontWeight: vistaActiva === 'fiado' ? 'bold' : 'normal', borderBottom: vistaActiva === 'fiado' ? '2px solid #1976d2' : 'none', background: 'none', border: 'none', cursor: 'pointer', color: vistaActiva === 'fiado' ? '#1976d2' : '#666' }}>
          📋 Clientes con Fiado ({clientesConFiado.length})
        </button>
        <button onClick={()=>setVistaActiva('aldia')} style={{ padding: '8px 16px', fontWeight: vistaActiva === 'aldia' ? 'bold' : 'normal', borderBottom: vistaActiva === 'aldia' ? '2px solid #2e7d32' : 'none', background: 'none', border: 'none', cursor: 'pointer', color: vistaActiva === 'aldia' ? '#2e7d32' : '#666' }}>
          ✅ Clientes al Día ({clientesAlDia.length})
        </button>
      </div>

      {vistaActiva === 'fiado' ? (
        <div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="p-4 bg-white rounded shadow">
              <div className="text-sm text-gray-500">Deuda total</div>
              <div className="text-xl font-bold">${totalsGlobal.totalDebt.toFixed(2)}</div>
            </div>
            <div className="p-4 bg-white rounded shadow">
              <div className="text-sm text-gray-500">Total pagado</div>
              <div className="text-xl font-bold">${totalsGlobal.totalPaid.toFixed(2)}</div>
            </div>
          </div>

          <form onSubmit={agregarCliente} className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4 bg-gray-100 p-4 rounded-lg shadow">
            <input name="nombre" placeholder="Nombre completo" value={nuevoCliente.nombre} onChange={handleChange} className="border p-2 rounded" />
            <input name="dni" placeholder="DNI/Cédula" value={nuevoCliente.dni} onChange={handleChange} className="border p-2 rounded" />
            <input name="telefono" placeholder="Teléfono" value={nuevoCliente.telefono} onChange={handleChange} className="border p-2 rounded" />
            <input name="direccion" placeholder="Dirección" value={nuevoCliente.direccion} onChange={handleChange} className="border p-2 rounded" />
            <input name="limite" type="number" placeholder="Límite de crédito" value={nuevoCliente.limite} onChange={handleChange} className="border p-2 rounded" />
            <button type="submit" className="bg-green-600 text-white rounded p-2 sm:col-span-2 hover:bg-green-700 transition">Agregar Cliente</button>
          </form>

          {clientsWithTotals.length === 0 ? (
            <p className="text-gray-500 italic">No hay clientes registrados.</p>
          ) : (
            <table className="w-full border-collapse shadow rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-gray-200 text-gray-700">
                  <th className="border p-2">Nombre</th>
                  <th className="border p-2">DNI</th>
                  <th className="border p-2">Teléfono</th>
                  <th className="border p-2">Deuda</th>
                  <th className="border p-2">Pagado</th>
                  <th className="border p-2">Pendiente</th>
                  <th className="border p-2">% Pagado</th>
                  <th className="border p-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {clientsWithTotals.map((c, i) => (
                  <tr key={c.id || i} className="text-center border hover:bg-gray-50">
                    <td className="border p-2 text-left">{c.nombre}</td>
                    <td className="border p-2 text-left font-mono">{c.dni || '-'}</td>
                    <td className="border p-2">{c.telefono}</td>
                    <td className={`border p-2 ${c.totals.totalDebt > (c.limite||0) ? 'text-red-600 font-bold' : ''}`}>${c.totals.totalDebt.toFixed(2)}</td>
                    <td className="border p-2">${c.totals.totalPaid.toFixed(2)}</td>
                    <td className="border p-2">${c.totals.pending.toFixed(2)}</td>
                    <td className="border p-2"><span className="px-2 py-1 rounded" style={{ background: c.totals.percent>=100? '#d1fae5' : '#eef2ff'}}>{c.totals.percent}%</span></td>
                    <td className="border p-2 flex justify-center gap-2">
                      <button onClick={() => openEditClient(i)} className="bg-indigo-600 text-white px-2 py-1 rounded hover:bg-indigo-700">Detalles</button>
                      <button onClick={() => exportFiadoPDF(i)} className="bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700">PDF</button>
                      <button onClick={() => eliminarCliente(i)} className="bg-red-600 text-white px-2 py-1 rounded hover:bg-red-700">Eliminar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {editingClientIndex != null && (
            <div className="modal">
              <div className="card" style={{ maxWidth: 900 }}>
                <h3>Editar — {editingClient?.nombre}</h3>
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <h4>Datos</h4>
                    <label>Nombre</label>
                    <input className="input" value={editingClient?.nombre || ''} onChange={e=>setEditingClient(prev=>({...prev, nombre: e.target.value}))} />
                    <label>DNI</label>
                    <input className="input" value={editingClient?.dni || ''} onChange={e=>setEditingClient(prev=>({...prev, dni: e.target.value}))} />
                    <label>Teléfono</label>
                    <input className="input" value={editingClient?.telefono || ''} onChange={e=>setEditingClient(prev=>({...prev, telefono: e.target.value}))} />
                    <label>Dirección</label>
                    <input className="input" value={editingClient?.direccion || ''} onChange={e=>setEditingClient(prev=>({...prev, direccion: e.target.value}))} />
                    <label>Límite</label>
                    <input className="input" type="number" value={editingClient?.limite || 0} onChange={e=>setEditingClient(prev=>({...prev, limite: Number(e.target.value)}))} />
                    <div style={{ display:'flex', gap:8, marginTop:12 }}>
                      <button className="btn bg-green-600 text-white" onClick={saveEditedClient}>Guardar</button>
                      <button className="btn bg-gray-400" onClick={()=>setEditingClientIndex(null)}>Cerrar</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div style={{ marginBottom: 12 }}>
            <h3>Clientes al Día</h3>
            <div className="small-muted">Clientes de ventas + fiados sin deuda pendiente</div>
          </div>

          {clientesAlDia.length === 0 ? (
            <p className="text-gray-500 italic">No hay clientes al día.</p>
          ) : (
            <table className="w-full border-collapse shadow rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-gray-200 text-gray-700">
                  <th className="border p-2">Nombre</th>
                  <th className="border p-2">Teléfono</th>
                  <th className="border p-2">DNI</th>
                  <th className="border p-2">Dirección</th>
                  <th className="border p-2">Última compra</th>
                  <th className="border p-2">Tipo</th>
                  <th className="border p-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {clientesAlDia.map((c, idx) => (
                  <tr key={c.id || idx} className="text-center border hover:bg-gray-50">
                    <td className="border p-2 text-left">{c.nombre}</td>
                    <td className="border p-2">{c.telefono || '-'}</td>
                    <td className="border p-2">{c.dni || '-'}</td>
                    <td className="border p-2">{c.direccion || '-'}</td>
                    <td className="border p-2">{c.fechaUltimaCompra ? new Date(c.fechaUltimaCompra).toLocaleDateString() : '-'}</td>
                    <td className="border p-2"><span className="px-2 py-1 rounded" style={{ background: c.tipo === 'venta' ? '#fef3c7' : '#dbeafe' }}>{c.tipo === 'venta' ? 'Venta' : 'Ex-Fiado'}</span></td>
                    <td className="border p-2 flex justify-center gap-2">
                      {c.tipo === 'venta' ? (
                        <button className="btn bg-green-600 text-white" onClick={()=>convertirEnFiado(c)}>Convertir</button>
                      ) : (
                        <span className="text-sm text-gray-500">Fiado</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {toast && (
        <div style={{ position:'fixed', right:20, bottom:20, minWidth:240, zIndex:9999 }}>
          <div className={`p-3 rounded shadow`} style={{ background: toast.type === 'success' ? '#16a34a' : (toast.type==='error' ? '#dc2626' : '#f59e0b'), color:'#fff' }}>{toast.text}</div>
        </div>
      )}
    </div>
  )
}
