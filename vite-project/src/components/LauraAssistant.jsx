import React, { useState, useEffect, useRef } from 'react'
import { useStore } from '../context/StoreContext'
import lauraEngine from '../chatbot/lauraEngine'
import lauraMemory from '../chatbot/lauraMemory'
import './LauraAssistant.css'

function SvgAvatar() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="48" height="48" rx="10" fill="url(#g)" />
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A2BE2" />
          <stop offset="1" stopColor="#FF4DA6" />
        </linearGradient>
      </defs>
      <g transform="translate(8,10)" fill="#fff">
        <circle cx="8" cy="6" r="6" opacity="0.95" />
        <path d="M0 22c0-6 16-6 16 0v2H0v-2z" opacity="0.9" />
      </g>
    </svg>
  )
}

export default function LauraAssistant(props) {
  const { usuario = null } = props || {}
  const { sales = [], products = [], fiados = [] } = useStore() || {}

  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('laura_history') || '[]') } catch (e) { return [] }
  })
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const bodyRef = useRef(null)
  const sessionIdRef = useRef(null)
  if (!sessionIdRef.current) sessionIdRef.current = lauraMemory.createSession()
  const sessionId = sessionIdRef.current

  useEffect(() => { sessionStorage.setItem('laura_history', JSON.stringify(history)) }, [history])
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight }, [history, open])

  useEffect(() => {
    if (!usuario) return
    const name = usuario.displayName || usuario.nombre || usuario.email || 'Usuario'
    try { lauraMemory.remember(sessionId, 'userName', name) } catch (e) { /* ignore */ }
    const greetedKey = `laura_greeted_${sessionId}`
    if (!sessionStorage.getItem(greetedKey)) {
      const greetMsg = `¡Hola ${name}! Soy Laura, tu asistente. Pregúntame por stock, ventas o clientes.`
      setHistory(h => [...h, { from: 'bot', text: greetMsg, meta: { systemGreeting: true } }])
      sessionStorage.setItem(greetedKey, '1')
    }
  }, [usuario, sessionId])

  const send = async () => {
    const text = (input || '').trim()
    if (!text) return
    setHistory(h => [...h, { from: 'user', text, at: Date.now() }])
    setInput('')
    setTyping(true)

    try {
      const result = await lauraEngine.processQuery({ text, storeContext: { sales, products, fiados }, sessionId })
      const botText = result && (result.text || result.response || result?.response?.text) || 'Lo siento, no pude procesar eso.'
      setHistory(h => [...h, { from: 'bot', text: botText, ts: Date.now(), meta: result.meta || {} }])
    } catch (err) {
      console.error('[LauraAssistant] error sending query', err)
      setHistory(h => [...h, { from: 'bot', text: 'Lo siento, hubo un error al procesar tu solicitud.' }])
    } finally {
      setTyping(false)
    }
  }

  return (
    <div className="laura-widget">
      {!open && (
        <button className="laura-open-btn" onClick={() => setOpen(true)} title="Abrir Laura">
          <SvgAvatar />
          Laura
        </button>
      )}

      {open && (
        <div className="laura-panel">
          <div className="laura-header">
            <div className="laura-avatar"><SvgAvatar /></div>
            <div>
              <div className="laura-title">Laura</div>
              <div className="laura-sub">Asistente de ventas</div>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <button onClick={() => setOpen(false)} style={{ border: 0, background: 'transparent', color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Cerrar</button>
            </div>
          </div>

          <div className="laura-body" ref={bodyRef}>
            {history.length === 0 && <div className="laura-empty">Hola, escribe tu consulta</div>}
            {history.map((m, i) => (
              <div key={(m.ts || i) + i} className={`laura-bubble ${m.from}`}>
                <div dangerouslySetInnerHTML={{ __html: (m.text || '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>') }} />
                {m.meta && m.meta.typing && <div className="laura-typing">Laura está escribiendo... <span className="laura-typing-dots"><span></span><span></span><span></span></span></div>}
              </div>
            ))}
            {typing && <div className="laura-typing">Laura está escribiendo... <span className="laura-typing-dots"><span></span><span></span><span></span></span></div>}
          </div>

          <div className="laura-input-row">
            <input className="laura-input" value={input} onChange={e => setInput(e.target.value)} placeholder="Pregunta sobre ventas, stock, clientes..." onKeyDown={e => e.key === 'Enter' && send()} />
            <button className="laura-send" onClick={send}>Enviar</button>
          </div>
        </div>
      )}
    </div>
  )
}
import React, { useState, useEffect, useRef } from 'react'
import { useStore } from '../context/StoreContext'
import lauraEngine from '../chatbot/lauraEngine'
import lauraMemory from '../chatbot/lauraMemory'
import './LauraAssistant.css'

function SvgAvatar() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="48" height="48" rx="10" fill="url(#g)" />
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A2BE2" />
          <stop offset="1" stopColor="#FF4DA6" />
        </linearGradient>
      </defs>
      <g transform="translate(8,10)" fill="#fff">
        <circle cx="8" cy="6" r="6" opacity="0.95" />
        <path d="M0 22c0-6 16-6 16 0v2H0v-2z" opacity="0.9" />
      </g>
    </svg>
  )
}

export default function LauraAssistant(props) {
  const { usuario = null } = props || {}
  const { sales = [], products = [], fiados = [] } = useStore() || {}

  // States and refs (hooks MUST be inside component)
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('laura_history') || '[]') } catch (e) { return [] }
  })
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const bodyRef = useRef(null)
  const sessionIdRef = useRef(null)
  if (!sessionIdRef.current) sessionIdRef.current = lauraMemory.createSession()
  const sessionId = sessionIdRef.current

  useEffect(() => { sessionStorage.setItem('laura_history', JSON.stringify(history)) }, [history])
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight }, [history, open])

  // One-time greeting + remember user name
  useEffect(() => {
    if (!usuario) return
    const name = usuario.displayName || usuario.nombre || usuario.email || 'Usuario'
    try { lauraMemory.remember(sessionId, 'userName', name) } catch (e) { /* ignore */ }
    const greetedKey = `laura_greeted_${sessionId}`
    if (!sessionStorage.getItem(greetedKey)) {
      const greetMsg = `¡Hola ${name}! Soy Laura, tu asistente. Pregúntame por stock, ventas o clientes.`
      setHistory(h => [...h, { from: 'bot', text: greetMsg, meta: { systemGreeting: true } }])
      sessionStorage.setItem(greetedKey, '1')
    }
  }, [usuario, sessionId])

  const send = async () => {
    const text = (input || '').trim()
    if (!text) return
    setHistory(h => [...h, { from: 'user', text, at: Date.now() }])
    setInput('')
    setTyping(true)

    try {
      const result = await lauraEngine.processQuery({ text, storeContext: { sales, products, fiados }, sessionId })
      // lauraEngine may return { text } or { response }
      const botText = result && (result.text || result.response || result?.response?.text) || 'Lo siento, no pude procesar eso.'
      setHistory(h => [...h, { from: 'bot', text: botText, ts: Date.now(), meta: result.meta || {} }])
    } catch (err) {
      console.error('[LauraAssistant] error sending query', err)
      setHistory(h => [...h, { from: 'bot', text: 'Lo siento, hubo un error al procesar tu solicitud.' }])
    } finally {
      setTyping(false)
    }
  }

  return (
    <div className="laura-widget">
      {!open && (
        <button className="laura-open-btn" onClick={() => setOpen(true)} title="Abrir Laura">
          <SvgAvatar />
          Laura
        </button>
      )}

      {open && (
        <div className="laura-panel">
          <div className="laura-header">
            <div className="laura-avatar"><SvgAvatar /></div>
            <div>
              <div className="laura-title">Laura</div>
              <div className="laura-sub">Asistente de ventas</div>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <button onClick={() => setOpen(false)} style={{ border: 0, background: 'transparent', color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Cerrar</button>
            </div>
          </div>

          <div className="laura-body" ref={bodyRef}>
            {history.length === 0 && <div className="laura-empty">Hola, escribe tu consulta</div>}
            {history.map((m, i) => (
              <div key={(m.ts || i) + i} className={`laura-bubble ${m.from}`}>
                <div dangerouslySetInnerHTML={{ __html: (m.text || '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>') }} />
                {m.meta && m.meta.typing && <div className="laura-typing">Laura está escribiendo... <span className="laura-typing-dots"><span></span><span></span><span></span></span></div>}
              </div>
            ))}
            {typing && <div className="laura-typing">Laura está escribiendo... <span className="laura-typing-dots"><span></span><span></span><span></span></span></div>}
          </div>

          <div className="laura-input-row">
            <input className="laura-input" value={input} onChange={e => setInput(e.target.value)} placeholder="Pregunta sobre ventas, stock, clientes..." onKeyDown={e => e.key === 'Enter' && send()} />
            <button className="laura-send" onClick={send}>Enviar</button>
          </div>
        </div>
      )}
    </div>
  )
}
import React, { useState, useEffect, useRef } from 'react'
import { useStore } from '../context/StoreContext'
import engine from '../chatbot/lauraEngine'
import memory from '../chatbot/lauraMemory'

// LauraAssistant — visual refresh: colores, burbujas redondeadas, avatar
import lauraEngine from '../chatbot/lauraEngine'
import lauraMemory from '../chatbot/lauraMemory'
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState(() => JSON.parse(sessionStorage.getItem('laura_history') || '[]'))
function SvgAvatar() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="48" height="48" rx="10" fill="url(#g)" />
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A2BE2" />
          <stop offset="1" stopColor="#FF4DA6" />
        </linearGradient>
      </defs>
      <g transform="translate(8,10)" fill="#fff">
        <circle cx="8" cy="6" r="6" opacity="0.95" />
        <path d="M0 22c0-6 16-6 16 0v2H0v-2z" opacity="0.9" />
      </g>
    </svg>
  )
}
  const [sessionId] = useState(() => initialSessionId || memory.createSession())
export default function LauraAssistant() {

  useEffect(() => { sessionStorage.setItem('laura_history', JSON.stringify(history)) }, [history])
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight }, [history, open])

  // Store user name and one-time greeting
  useEffect(() => {
    if (!usuario) return
    const name = usuario.displayName || usuario.nombre || usuario.email || 'Usuario'
    try { memory.remember(sessionId, 'userName', name) } catch (e) {}
    const greetedKey = `laura_greeted_${sessionId}`
    if (!sessionStorage.getItem(greetedKey)) {
      const greetMsg = `¡Hola ${name}! Soy Laura, tu asistente. Pregúntame por stock, ventas o clientes.`
      setHistory(h => [...h, { from: 'bot', text: greetMsg, meta: { systemGreeting: true } }])
      sessionStorage.setItem(greetedKey, '1')
    }
  }, [usuario, sessionId])

  const send = async () => {
    const text = (input || '').trim()
    if (!text) return
    setHistory(h => [...h, { from: 'user', text, at: new Date().toISOString() }])
    setInput('')
    // typing placeholder
    setHistory(h => [...h, { from: 'bot', text: '...', meta: { typing: true } }])

    const resp = await new Promise(resolve => {
      setTimeout(() => {
        const r = engine.processQuery({ text, storeContext: { sales, products, fiados }, sessionId })
        resolve(r)
      }, 400)
    })

    // remove typing placeholder
    setHistory(h => h.filter(m => !(m.from==='bot' && m.meta && m.meta.typing)))
    setHistory(h => [...h, { from: 'bot', text: resp.text || 'Lo siento, no pude procesar eso.' , meta: resp.meta || {} }])
  }

  return (
    <div style={{position:'fixed',right:20,bottom:20,zIndex:9999}}>
      <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:8}}>
        {!open && (
            <button
            onClick={()=>setOpen(true)}
            style={{
              background: 'linear-gradient(135deg, #8a2be2 0%, #ff6ec7 100%)',
              color:'#fff',
              border:'none',
              padding:'12px 16px',
              borderRadius:999,
              boxShadow:'0 8px 26px rgba(138,43,226,0.18)',
              fontWeight:700,
              cursor:'pointer'
            }}
            title="Abrir Laura"
            >
            Laura
          </button>
        )}

        {open && (
          <div style={{
            width:380,
            maxWidth:'calc(100vw - 30px)',
            height:540,
            background:'#fff',
            borderRadius:18,
            boxShadow:'0 18px 40px rgba(0,0,0,0.12)',
            display:'flex',
            flexDirection:'column',
            overflow:'hidden',
            border: '1px solid rgba(138,43,226,0.08)'
          }}>
            <div style={{
              padding:14,
              display:'flex',
              alignItems:'center',
              gap:12,
              background: 'linear-gradient(90deg, rgba(138,43,226,0.95) 0%, rgba(255,110,199,0.92) 100%)',
              color:'#fff'
            }}>
              <div style={{
                width:48,
                height:48,
                borderRadius:'50%',
                background:'rgba(255,255,255,0.18)',
                display:'flex',
                alignItems:'center',
                justifyContent:'center',
                fontSize:22,
                fontWeight:700
              }}><span style={{fontWeight:800}}>L</span></div>
              <div style={{flex:1}}>
                <div style={{fontWeight:800,fontSize:15}}>Laura • Asistente</div>
                <div style={{fontSize:12,opacity:0.95}}>Pregúntame por stock, ventas o clientes</div>
              </div>
              <div>
                <button onClick={()=>setOpen(false)} style={{border:0,background:'transparent',color:'#fff',cursor:'pointer',fontWeight:700}}>Cerrar</button>
              </div>
            </div>

            <div ref={bodyRef} style={{padding:14,flex:1,overflow:'auto',display:'flex',flexDirection:'column',gap:10,background:'#fbfdfe'}}>
              {history.length === 0 && (
                <div style={{padding:12,textAlign:'center',color:'#6b7280',fontSize:13}}>
                  Hola, soy Laura<br/>Pregúntame sobre: ventas, stock, clientes, estrategias...
                </div>
              )}
              {history.map((m, idx) => (
                <div key={idx} style={{alignSelf: m.from === 'user' ? 'flex-end' : 'flex-start',maxWidth:'78%'}}>
                  <div style={{
                    background: m.from==='user' ? 'linear-gradient(135deg,#00bfa6 0%, #66e2c3 100%)' : 'linear-gradient(90deg,#f7f0ff,#fff0fb)',
                    color: m.from==='user' ? '#053f35' : '#1f2937',
                    padding:'12px 14px',
                    borderRadius:16,
                    boxShadow: m.from==='user' ? '0 6px 18px rgba(0,191,166,0.12)' : '0 4px 12px rgba(138,43,226,0.06)',
                    whiteSpace:'pre-wrap',
                    wordBreak:'break-word',
                    border: m.from==='bot' ? '1px solid rgba(138,43,226,0.06)' : 'none'
                  }}>
                    <div dangerouslySetInnerHTML={{__html: (m.text||'').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br/>') }} />
                    {m.meta && m.meta.typing && <div style={{marginTop:8,fontSize:12,color:'#6b7280'}}>Laura está escribiendo...</div>}
                  </div>
                </div>
              ))}
            </div>

            <div style={{padding:12,display:'flex',gap:8,alignItems:'center',borderTop:'1px solid rgba(138,43,226,0.06)',background:'#fff'}}>
              <input
                value={input}
                onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>e.key==='Enter' && send()}
                placeholder='Escribí tu consulta...'
                style={{
                  flex:1,
                  padding:'12px 14px',
                  borderRadius:12,
                  border:'1px solid rgba(138,43,226,0.08)',
                  outline:'none'
                }}
              />
              <button onClick={send} style={{
                background: 'linear-gradient(135deg, #00bfa6 0%, #8a2be2 100%)',
                color:'#fff',
                border:0,
                padding:'10px 14px',
                borderRadius:12,
                fontWeight:700,
                cursor:'pointer'
              }}>Enviar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
