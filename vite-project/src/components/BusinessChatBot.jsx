import React, { useState } from 'react'
import useBusinessChatBot from '../hooks/useBusinessChatBot'
import { useStore } from '../context/StoreContext'

// Simple floating chatbot for the business owner
export default function BusinessChatBot({ isOwnerProp }){
  // Security: verify owner. You can replace this check with your auth/user role logic.
  const store = useStore()
  const isOwner = typeof isOwnerProp === 'boolean' ? isOwnerProp : (store && store.company && store.company.isOwner)
  const { history, sendMessage, clearHistory, generateWhatsAppLink, generateWhatsAppMessage, getLowStockProducts } = useBusinessChatBot()

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')

  if (!isOwner) return null // no render para usuarios no autorizados

  const handleSend = async () => {
    const txt = (input || '').trim()
    if (!txt) return
    await sendMessage(txt)
    setInput('')
  }

  const lastBotMessage = history.slice().reverse().find(m => m.sender === 'bot')

  return (
    <div>
      <div style={{ position:'fixed', right:20, bottom:20, zIndex:9999 }}>
        {open ? (
          <div style={{ width:360, maxWidth:'90vw', height:480, display:'flex', flexDirection:'column', background:'#fff', boxShadow:'0 6px 18px rgba(0,0,0,0.12)', borderRadius:8, overflow:'hidden' }}>
            <div style={{ padding:12, background:'#0ea5a1', color:'#fff', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div style={{ fontWeight:700 }}>Business ChatBot</div>
              <div style={{ display:'flex', gap:8 }}>
                <button className="btn" onClick={()=>{ const low = getLowStockProducts(5); if (low && low.length) { const t = `Productos con stock bajo: ${low.map(p=>p.name||p.titulo||p.id+'('+p.stock+')').join(', ')}`; sendMessage(t) } else sendMessage('stock bajo') }}>Detectar stock bajo</button>
                <button className="btn" onClick={()=>clearHistory()}>Limpiar</button>
                <button className="btn" onClick={()=>setOpen(false)}>Cerrar</button>
              </div>
            </div>

            <div style={{ flex:1, padding:12, overflowY:'auto', display:'flex', flexDirection:'column', gap:8 }}>
              {history.length === 0 && <div className="small-muted">Inicia con: "stock bajo", "recomendar cliente {'<id>'}", "sugerir combos"</div>}
              {history.map(m=> (
                <div key={m.id} style={{ alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start', maxWidth:'80%' }}>
                  <div style={{ background: m.sender === 'user' ? '#dcfce7' : '#f1f5f9', padding:8, borderRadius:6, fontSize:13 }}>
                    <div style={{ fontSize:12, color:'#64748b' }}>{m.sender === 'user' ? 'Tú' : 'Bot'}</div>
                    <div style={{ whiteSpace:'pre-wrap' }}>{m.text}</div>
                    {m.meta && m.meta.type === 'recommend' && Array.isArray(m.meta.payload) && (
                      <div style={{ marginTop:8 }}>
                        <small>Acciones:</small>
                        <div style={{ display:'flex', gap:8, marginTop:6 }}>
                          {m.meta.payload.map(p => (
                            <button key={p.id||p.name} className="btn" onClick={()=>{
                              const msg = generateWhatsAppMessage({ client: {}, product: p, reason: 'Porque suele comprar productos relacionados' })
                              const url = generateWhatsAppLink((store.company && store.company.phone) || '', msg)
                              window.open(url, '_blank')
                            }}>{p.name || p.titulo || p.id} → WhatsApp</button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ padding:10, borderTop:'1px solid #eef2f7', display:'flex', gap:8, alignItems:'center' }}>
              <input value={input} onChange={e=>setInput(e.target.value)} placeholder="Escribe tu consulta..." className="input" style={{ flex:1 }} onKeyDown={(e)=>{ if (e.key === 'Enter') handleSend() }} />
              <button className="btn" onClick={handleSend}>Enviar</button>
            </div>
          </div>
        ) : (
          <button onClick={()=>setOpen(true)} style={{ width:64, height:64, borderRadius:999, background:'#0ea5a1', color:'#fff', fontSize:24, border:'none', cursor:'pointer' }} title="Abrir Business Chat">💬</button>
        )}
      </div>
    </div>
  )
}

/*
  INSTRUCCIONES DE INTEGRACIÓN:
  - Envuelve tu App (o la ruta Reportes) con <ChatBotProvider> en tu árbol de componentes.
    Ejemplo (index.jsx o App.jsx):

    import { ChatBotProvider } from './context/ChatBotContext'
    import BusinessChatBot from './components/BusinessChatBot'

    <StoreProvider>
      <ChatBotProvider>
        <App />
        <BusinessChatBot isOwnerProp={true} />
      </ChatBotProvider>
    </StoreProvider>

  - Seguridad: Reemplaza la comprobación `isOwner` por tu lógica de autenticación real (por ejemplo
    comprobar `auth.user.role === 'owner'` o `useStore().company.isOwner`).
  - Sustituye las funciones de ejemplo en `ChatBotContext` (getSales/getProducts/getClients/processQuery)
    por llamadas a tus endpoints backend si necesitas más precisión o usar un LLM remoto.
*/
