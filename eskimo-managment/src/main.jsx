import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './components/App'
import { BrowserRouter } from 'react-router-dom'
// MANAGEMENT LEGACY JWT CLEANUP
//
// Remover exclusivamente o token persistente
// utilizado pelas versoes anteriores.
//
// Nao transferir a sessao antiga para
// sessionStorage e nao apagar registros do PDV.

try {

    window.localStorage.removeItem("jwt")

} catch {

    // O Management nao utiliza o token antigo,
    // mesmo quando o armazenamento esta indisponivel.
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App/>
    </BrowserRouter>
  </StrictMode>,
)
