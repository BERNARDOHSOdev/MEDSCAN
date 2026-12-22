export const SHARE_SECTIONS = [
  { id: "allergies", label: "Alergias", icon: "shield-alert-outline" },
  { id: "medications", label: "Medicamentos em uso", icon: "pill" },
  { id: "vitals", label: "Sinais vitais", icon: "heart-pulse" },
  { id: "labs", label: "Exames", icon: "flask-outline" },
  { id: "symptoms", label: "Diário de sintomas", icon: "notebook-heart-outline" },
  { id: "vaccines", label: "Vacinas", icon: "needle" },
  { id: "cycle", label: "Ciclo menstrual", icon: "water-outline" },
  { id: "files", label: "Arquivos de exames", icon: "file-image-outline" }
];
export const DEFAULT_SECTIONS = ["allergies", "medications", "vitals", "labs", "symptoms", "vaccines"];
export const DURATIONS = [{ id: 1, label: "1 hora" }, { id: 24, label: "24 horas" }, { id: 72, label: "3 dias" }, { id: 168, label: "7 dias" }];

// "expira em 3 h", "expira em 2 dias", "expirou"
export function expiresLabel(expiresAt, now = Date.now()) {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "expirou";
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 60) return `expira em ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `expira em ${hours} h`;
  return `expira em ${Math.round(hours / 24)} dias`;
}

// Short device description from a browser user agent, for the access log.
export function deviceLabel(agent = "") {
  const os = /iPhone|iPad/.test(agent) ? "iPhone/iPad" : /Android/.test(agent) ? "Android" : /Windows/.test(agent) ? "Windows" : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  const browser = /Edg\//.test(agent) ? "Edge" : /Chrome\//.test(agent) ? "Chrome" : /Firefox\//.test(agent) ? "Firefox" : /Safari\//.test(agent) ? "Safari" : "";
  return [browser, os].filter(Boolean).join(" no ") || "Navegador não identificado";
}
