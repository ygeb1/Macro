import { createContext, useContext } from 'react'

export const MessagesContext = createContext(null)

// showMessage(text) shows a short note, showError(text) a red one
// showMessage(text, onUndo) adds an Undo button
// confirm({ title, text, button }) resolves to true or false
export const useMessages = () => useContext(MessagesContext)
