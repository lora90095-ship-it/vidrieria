import React, { createContext, useState, useEffect, useCallback } from 'react'
import { useStore } from '../context/StoreContext'

// Chat message shape:
// { id, sender: 'user'|'bot', text, meta?: { type, payload } , createdAt }

export const ChatBotContext = createContext(null)

export function ChatBotProvider({ children, sessionKey = 'business_chat_history' }) {
  const { sales = [], products = [], fiados = [], actions, company = {} } = useStore()

  // Persist history between browser sessions (localStorage) — persists until explicitly cleared
  const [history, setHistory] = useState(() => {
    try {
      const raw = localStorage.getItem(sessionKey)
      return raw ? JSON.parse(raw) : []
    } catch (e) {
      return []
    }
  })

  useEffect(() => {
    try { localStorage.setItem(sessionKey, JSON.stringify(history)) } catch (e) { }
  }, [history, sessionKey])

  // Helper: push message to history
  const pushMessage = useCallback((msg) => {
    setHistory(h => [...h, { id: Date.now().toString() + Math.random().toString(36).slice(2), createdAt: new Date().toISOString(), ...msg }])
  }, [])

  // Utility functions (replace with your real endpoints if needed)
  // IMPORTANT: These are example implementations using in-memory store from useStore().

  // Obtener ventas (filtrado por rango opcional)
  const getSales = useCallback((filter = {}) => {
    // filter: { start, end, clientId }
    let list = Array.isArray(sales) ? sales.slice() : []
    if (filter.clientId) list = list.filter(s => String(s.clienteFiado || s.clienteId || '') === String(filter.clientId))
    if (filter.start) list = list.filter(s => new Date(s.date) >= new Date(filter.start))
    if (filter.end) list = list.filter(s => new Date(s.date) <= new Date(filter.end))
    return list
  }, [sales])

  const getProducts = useCallback(() => Array.isArray(products) ? products : [], [products])
  const getClients = useCallback(() => Array.isArray(fiados) ? fiados : [], [fiados])

  // Detectar productos con stock por debajo de un umbral
  const getLowStockProducts = useCallback((threshold = 5) => {
    return getProducts().filter(p => p.stock != null && Number(p.stock) <= threshold)
  }, [getProducts])

  // Recomendación simple: dado historial de compras de un cliente, buscar productos que suelen venderse juntos
  const recommendForClient = useCallback((clientId, max = 5) => {
    // Construir co-purchase map a partir de todas las ventas
    const coCounts = {}
    const clientPurchases = getSales({ clientId })
    // si no hay historial del cliente, recomendar top por ventas
    if (!clientPurchases || clientPurchases.length === 0) {
      // fallback: top vendidos globalmente (por frecuencia)
      const freq = {}
      getSales().forEach(s => (s.items || []).forEach(it => { freq[it.id] = (freq[it.id] || 0) + (Number(it.qty || 1)) }))
      const top = Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,max).map(([id]) => getProducts().find(p=>String(p.id)===String(id))).filter(Boolean)
      return top
    }

    // mapear co-ocurrencias
    getSales().forEach(s => {
      const ids = (s.items || []).map(it => String(it.id))
      ids.forEach(a => ids.forEach(b => { if (a!==b) { const key = `${a}::${b}`; coCounts[key] = (coCounts[key] || 0) + 1 } }))
    })

    // productos que el cliente compró
    const boughtIds = new Set((clientPurchases.flatMap(s => (s.items || []).map(it => String(it.id))) || []))

    // calcular score para candidatos
    const scores = {}
    Object.entries(coCounts).forEach(([k, v]) => {
      const [a,b] = k.split('::')
      if (b && boughtIds.has(a)) scores[b] = (scores[b] || 0) + v
    })

    const sorted = Object.entries(scores).sort((a,b)=>b[1]-a[1]).slice(0,max).map(([id]) => getProducts().find(p=>String(p.id)===String(id))).filter(Boolean)
    return sorted
  }, [getSales, getProducts])

  // Sugerir combos basados en co-ocurrencia global simple
  const suggestCombos = useCallback((max = 10) => {
    const pairCounts = {}
    getSales().forEach(s => {
      const ids = (s.items || []).map(it => String(it.id))
      for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) {
        const a = ids[i], b = ids[j]
        const key = a<b ? `${a}::${b}` : `${b}::${a}`
        pairCounts[key] = (pairCounts[key]||0)+1
      }
    })
    return Object.entries(pairCounts).sort((a,b)=>b[1]-a[1]).slice(0,max).map(([k,count]) => {
      const [a,b] = k.split('::')
      return { products: [ getProducts().find(p=>String(p.id)===a), getProducts().find(p=>String(p.id)===b) ].filter(Boolean), score: count }
    }).filter(x=>x.products && x.products.length===2)
  }, [getSales, getProducts])

  // Generar texto para WhatsApp (no enviar)
  const generateWhatsAppMessage = useCallback(({ client, product, reason }) => {
    const name = client?.nombre || client?.name || 'Cliente'
    const productName = product?.name || product?.titulo || 'este producto'
    const msg = `Hola ${name}! 👋\nTe recomiendo ${productName}. ${reason || 'Creo que te puede interesar según tus compras anteriores.'}\nSi quieres, responde y te preparo la reserva.`
    return msg
  }, [])

  // Generador de respuesta simple del bot (puedes conectar un LLM aquí si quieres)
  const processQuery = useCallback(async (text) => {
    // No revelar datos sensibles sin confirmación explícita
    const normalized = (text || '').toLowerCase()

    if (normalized.includes('stock bajo') || normalized.includes('productos por quedar')) {
      const low = getLowStockProducts(5)
      if (low.length === 0) return { text: 'No hay productos con stock bajo por ahora.', meta: { type: 'low_stock', payload: [] } }
      return { text: `Productos con stock bajo (${low.length}): ${low.map(p=>`${p.name||p.titulo||p.id} (${p.stock})`).join(', ')}`, meta: { type: 'low_stock', payload: low } }
    }

    if (normalized.startsWith('recomendar cliente')) {
      // formato: "recomendar cliente <id|nombre>"
      const parts = text.split(' ')
      const clientId = parts[2]
      const recs = recommendForClient(clientId)
      if (!recs || recs.length===0) return { text: 'No tengo recomendaciones basadas en su historial.', meta:{type:'recommend',payload:[]}} 
      return { text: `Recomendaciones: ${recs.map(r=>r.name||r.titulo||r.id).join(', ')}`, meta: { type: 'recommend', payload: recs } }
    }

    if (normalized.includes('sugerir combos')) {
      const combos = suggestCombos()
      if (!combos || combos.length===0) return { text: 'No se encontraron combos frecuentes.', meta:{type:'combos',payload:[]} }
      return { text: `Combos sugeridos: ${combos.slice(0,5).map(c=> c.products.map(p=>p.name||p.titulo||p.id).join(' + ')).join(' | ')}`, meta:{type:'combos', payload: combos} }
    }

    // fallback: pequeña respuesta generada localmente
    return { text: "Lo siento, no entendí. Puedes pedirme: 'stock bajo', 'recomendar cliente <id>', o 'sugerir combos'.", meta: { type: 'unknown' } }
  }, [getLowStockProducts, recommendForClient, suggestCombos])

  // sendMessage: añade mensaje del usuario y genera respuesta del bot (sin llamadas externas por defecto)
  const sendMessage = useCallback(async (text) => {
    pushMessage({ sender: 'user', text })
    // procesar (puedes conectarlo a un LLM o endpoint backend aquí)
    const resp = await processQuery(text)
    if (resp) {
      pushMessage({ sender: 'bot', text: resp.text, meta: resp.meta })
    }
  }, [pushMessage, processQuery])

  const clearHistory = useCallback(() => { setHistory([]); try{ localStorage.removeItem(sessionKey) }catch(e){} }, [sessionKey])

  // Generar enlace de WhatsApp codificado (no envía) — solo devuelve URL
  const generateWhatsAppLink = useCallback((phoneNumber, message) => {
    const cleaned = (phoneNumber || '').replace(/\D/g, '')
    const encoded = encodeURIComponent(message || '')
    return `https://wa.me/${cleaned}?text=${encoded}`
  }, [])

  return (
    <ChatBotContext.Provider value={{
      history,
      sendMessage,
      clearHistory,
      getSales,
      getProducts,
      getClients,
      getLowStockProducts,
      recommendForClient,
      suggestCombos,
      generateWhatsAppMessage,
      generateWhatsAppLink,
      // Nota: expongo actions por si quieres llamar acciones del store desde el bot
      actions,
      company
    }}>
      {children}
    </ChatBotContext.Provider>
  )
}

/*
  INSTRUCCIONES:
  - Para conectar endpoints reales (por ejemplo llamadas a tu API/servidor), reemplaza las funciones
    getSales/getProducts/getClients por fetch(es) a tus endpoints o llama a tus utilidades existentes.
  - Si deseas usar un LLM (local o remoto), en `processQuery` realiza la llamada al backend que invoque
    el modelo y devuelve la respuesta; recuerda validar que el usuario actual es el dueño antes de
    revelar datos sensibles.
*/
