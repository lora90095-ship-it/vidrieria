import { useContext } from 'react'
import { ChatBotContext } from '../context/ChatBotContext'
import { processQuery } from '../utils/lauraEngine'

/**
 * Hook de conveniencia para LAURA: combina el contexto del chat con el motor LAURA
 * Procesa consultas usando el nuevo sistema de intenciones y respuestas personalizadas
 */
export default function useLauraChatBot() {
  const ctx = useContext(ChatBotContext)
  if (!ctx) throw new Error('useLauraChatBot debe usarse dentro de ChatBotProvider')

  const { getSales, getProducts, getClients, sendMessage } = ctx

  /**
   * Procesa una consulta del usuario usando el motor LAURA
   * Normaliza el texto, detecta intención, extrae datos y genera respuesta
   */
  const askLAURA = async (userInput) => {
    try {
      const sales = getSales()
      const products = getProducts()
      const clients = getClients()

      // Construir contexto de tienda
      const storeContext = {
        sales,
        products,
        fiados: clients,
      }

      // Procesar con el nuevo motor de LAURA
      const result = processQuery(userInput, storeContext)

      return {
        text: result.response,
        intent: result.intent,
        params: result.params,
        metadata: result.metadata,
      }
    } catch (error) {
      console.error('Error en LAURA:', error)
      return {
        text: 'Disculpa, tuve un problema procesando tu consulta. 😓',
        intent: 'error',
        error: error.message,
      }
    }
  }

  return {
    ...ctx,
    askLAURA,
  }
}

