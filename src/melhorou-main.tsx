import '@fontsource-variable/bricolage-grotesque'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Melhorou } from './Melhorou.tsx'
import './melhorou.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Melhorou />
  </StrictMode>,
)
