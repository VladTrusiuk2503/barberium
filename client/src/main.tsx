import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './fonts.css'
import './index.css'
import { initAppUpdate } from './pwa/initAppUpdate'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('No element with id="root" found')
}

initAppUpdate()

const root = ReactDOM.createRoot(rootElement)
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
