import React, { useState, useRef, useEffect } from 'react'
import { processQuery } from '../utils/lauraEngine'
import { useStore } from '../context/StoreContext'
import * as memoryManager from '../utils/memoryManager'

/**
 * LauraChatBot Component
 * Chatbot flotante mejorado con motor de intenciones, análisis lingüístico
 * y respuestas personalizadas basadas en datos del negocio.
 */
export default function LauraChatBot({ usuario }) {
  // Solo renderizar si hay sesión iniciada
  if (!usuario) return null

  const { sales, products, fiados } = useStore()
  
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef(null)

  // Auto-scroll al final de los mensajes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Sembrar la memoria conversacional con datos existentes de la app
  const [memorySeeded, setMemorySeeded] = useState(false)

  useEffect(() => {
    // Solo seedear una vez o cuando se abra el chat
    async function seedMemoryFromStore() {
      try {
        memoryManager.loadMemory()

        // Evitar re-seed frecuente
        if (memorySeeded) return

        // Sembrar precios desde products
        (products || []).forEach(p => {
          const name = (p.name || p.titulo || p.id || '').toString()
          const price = p.price || p.precio || null
          if (name && price != null) {
            memoryManager.rememberPrice(name, price)
          }
        })

        // Sembrar compras desde sales
        ;(sales || []).forEach(sale => {
          // Determinar nombre de cliente
          const clientName = sale.clienteFiado || sale.clientName || sale.client || sale.customer || sale.cliente || null
          ;(sale.items || []).forEach(item => {
            const productName = item.name || item.title || item.productName || item.productId || item.id || null
            const qty = item.qty || item.quantity || 1
            const itemPrice = item.price || item.unitPrice || item.precio || null
            if (clientName && productName) {
              memoryManager.rememberClientPurchase(clientName, productName, qty, itemPrice)
            }
          })
        })

        setMemorySeeded(true)
        console.log('[LAURA] Memoria inicial sembrada desde el contexto de la app')
      } catch (err) {
        console.warn('[LAURA] Error seedando memoria:', err)
      }
    }

    // Seed cuando se abre el chat por primera vez
    if (open && !memorySeeded) seedMemoryFromStore()
    // También intentar seed al montar si el chat está abierto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sales, products, fiados, memorySeeded])

  /**
   * Procesa y envía un mensaje del usuario
   */
  const handleSendMessage = async () => {
    const trimmed = input.trim()
    if (!trimmed || isLoading) return

    // Agregar mensaje del usuario al chat
    const userMsg = { id: Date.now(), sender: 'user', text: trimmed }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setIsLoading(true)

    try {
      // Construir contexto de tienda
      const storeContext = {
        sales: sales || [],
        products: products || [],
        fiados: fiados || [],
      }

      // Procesar con el motor LAURA
      const result = processQuery(trimmed, storeContext)

      // Agregar respuesta del bot
      const botMsg = {
        id: Date.now() + 1,
        sender: 'bot',
        text: result.response,
        intent: result.intent,
      }
      setMessages(prev => [...prev, botMsg])
    } catch (error) {
      console.error('Error en LAURA:', error)
      const errorMsg = {
        id: Date.now() + 1,
        sender: 'bot',
        text: 'Disculpa, tuve un problema. 😓 Intenta de nuevo.',
      }
      setMessages(prev => [...prev, errorMsg])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const clearMessages = () => {
    setMessages([])
  }

  return (
    <div>
      {/* Botón flotante */}
      <div style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 9999 }}>
        {open ? (
          /* Ventana del chat */
          <div style={{
            width: 380,
            maxWidth: '95vw',
            height: 540,
            display: 'flex',
            flexDirection: 'column',
            background: '#fff',
            boxShadow: '0 10px 40px rgba(110, 76, 185, 0.2)',
            borderRadius: 16,
            overflow: 'hidden',
            border: '1px solid #e9d5ff'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '14px 16px',
              background: 'linear-gradient(135deg, #6e4cb9 0%, #8367d6 100%)',
              color: '#fff'
            }}>
              {/* Avatar */}
              <div style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 24,
                fontWeight: 'bold',
                flexShrink: 0
              }}>
                🤖
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Laura • Asistente IA</div>
                <div style={{ fontSize: 11, opacity: 0.8 }}>Motor de intenciones</div>
              </div>
              {/* Botones cerrar y limpiar */}
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <button onClick={() => clearMessages()} style={{
                  background: 'rgba(255,255,255,0.2)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: 6,
                  padding: '4px 8px',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.35)'}
                onMouseLeave={e => e.target.style.background = 'rgba(255,255,255,0.2)'}
                >
                  Limpiar
                </button>
                <button onClick={() => setOpen(false)} style={{
                  background: 'rgba(255,255,255,0.2)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: 6,
                  padding: '4px 8px',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.35)'}
                onMouseLeave={e => e.target.style.background = 'rgba(255,255,255,0.2)'}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Mensajes */}
            <div style={{
              flex: 1,
              padding: '16px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: '#f8f7fc'
            }}>
              {messages.length === 0 && (
                <div style={{
                  padding: 12,
                  textAlign: 'center',
                  color: '#9ca3af',
                  fontSize: 13,
                  lineHeight: 1.6
                }}>
                  Hola, soy Laura 👋 Tu asistente inteligente.<br/>
                  Pregúntame sobre: ventas, stock, clientes, estrategias... 📊
                  <br/><br/>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>
                    Puedo analizar datos, recordar compras y sugerir mejoras.
                  </span>
                </div>
              )}
              {messages.map(msg => (
                <div key={msg.id} style={{
                  display: 'flex',
                  justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                  marginBottom: 0
                }}>
                  <div style={{
                    maxWidth: '75%',
                    padding: '10px 14px',
                    borderRadius: msg.sender === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                    background: msg.sender === 'user'
                      ? 'linear-gradient(135deg, #6e4cb9 0%, #8367d6 100%)'
                      : '#fff',
                    color: msg.sender === 'user' ? '#fff' : '#1f2937',
                    fontSize: 14,
                    lineHeight: 1.5,
                    boxShadow: msg.sender === 'user'
                      ? '0 2px 8px rgba(110, 76, 185, 0.15)'
                      : '0 1px 3px rgba(0, 0, 0, 0.1)',
                    border: msg.sender === 'user' ? 'none' : '1px solid #e9d5ff',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word'
                  }}>
                    {msg.text}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div style={{
                  display: 'flex',
                  justifyContent: 'flex-start'
                }}>
                  <div style={{
                    padding: '10px 14px',
                    borderRadius: '16px 16px 16px 4px',
                    background: '#fff',
                    color: '#6e4cb9',
                    fontSize: 14,
                    border: '1px solid #e9d5ff',
                    fontStyle: 'italic'
                  }}>
                    Laura está pensando... 🤔
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div style={{
              padding: '12px 14px',
              borderTop: '1px solid #e9d5ff',
              display: 'flex',
              gap: 10,
              alignItems: 'flex-end',
              background: '#fff'
            }}>
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="¿Qué necesitas saber?"
                disabled={isLoading}
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  border: '1px solid #e9d5ff',
                  borderRadius: 8,
                  fontSize: 14,
                  fontFamily: 'inherit',
                  outline: 'none',
                  transition: 'border-color 0.2s',
                  boxSizing: 'border-box',
                  opacity: isLoading ? 0.6 : 1,
                  cursor: isLoading ? 'not-allowed' : 'text'
                }}
                onFocus={e => { if (!isLoading) e.target.style.borderColor = '#6e4cb9' }}
                onBlur={e => e.target.style.borderColor = '#e9d5ff'}
              />
              <button
                onClick={handleSendMessage}
                disabled={!input.trim() || isLoading}
                style={{
                  background: (input.trim() && !isLoading) ? 'linear-gradient(135deg, #6e4cb9 0%, #8367d6 100%)' : '#ddd',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '10px 16px',
                  cursor: (input.trim() && !isLoading) ? 'pointer' : 'not-allowed',
                  fontWeight: 600,
                  fontSize: 13,
                  transition: 'opacity 0.2s'
                }}
                onMouseEnter={e => { if (input.trim() && !isLoading) e.target.style.opacity = '0.85' }}
                onMouseLeave={e => { if (input.trim() && !isLoading) e.target.style.opacity = '1' }}
              >
                {isLoading ? '...' : 'Enviar'}
              </button>
            </div>
          </div>
        ) : (
          /* Botón flotante cerrado */
          <button
            onClick={() => setOpen(true)}
            title="Abrir Laura"
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #6e4cb9 0%, #8367d6 100%)',
              color: '#fff',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 32,
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(110, 76, 185, 0.3)',
              transition: 'transform 0.2s, box-shadow 0.2s',
              fontWeight: 'bold'
            }}
            onMouseEnter={e => {
              e.target.style.transform = 'scale(1.1)'
              e.target.style.boxShadow = '0 8px 25px rgba(110, 76, 185, 0.4)'
            }}
            onMouseLeave={e => {
              e.target.style.transform = 'scale(1)'
              e.target.style.boxShadow = '0 6px 20px rgba(110, 76, 185, 0.3)'
            }}
          >
            🤖
          </button>
        )}
      </div>
    </div>
  )
}
