import { useContext } from 'react'
import { ChatBotContext } from '../context/ChatBotContext'

export default function useBusinessChatBot(){
  const ctx = useContext(ChatBotContext)
  if (!ctx) throw new Error('useBusinessChatBot debe usarse dentro de ChatBotProvider')
  return ctx
}
