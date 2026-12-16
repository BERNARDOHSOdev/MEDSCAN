import { useEffect, useState } from "react";
import api from "../api/client";

// Name shown under the title when the screen is about a relative.
export default function usePersonName(personId) {
  const [name, setName] = useState("");
  useEffect(() => {
    let active = true;
    if (personId === "self") { setName(""); return undefined; }
    api.get("/profile").then(response => { if (active) setName(response.data.profile?.relatives?.find(person => person.id === personId)?.name || ""); }).catch(() => {});
    return () => { active = false; };
  }, [personId]);
  return name;
}
