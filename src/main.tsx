import { createRoot } from "react-dom/client";
import App from "./App.tsx";
// Fontes empacotadas com o app (não dependem do Google Fonts e funcionam com o app instalado offline).
// Só o subconjunto "latin" (cobre acentos e ç) e os pesos usados, para não pesar no carregamento.
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "./index.css";
import { registerServiceWorker } from "./utils/pwa";

createRoot(document.getElementById("root")!).render(<App />);
registerServiceWorker();
