import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import './ui.css'
import './market.css'
import './directory.css'
import './expansion.css'
import './studio.css'
import './identity.css'
import App from './App.jsx'
import './experience.css'
import '@fontsource/gelasio/700.css'
import '@fontsource/lato/400.css'
import '@fontsource/lato/700.css'
import './editorial.css'
import './prism.css'
import './midnight.css'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, networkMode: 'always' } },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
