"use client";
import { useEffect, useState } from "react";
import { MODELS, getKey, getModel, setKey, setModel } from "./store";

// BYOK: Groq key lives only in this browser's localStorage and is sent per request.
export default function KeyBar() {
  const [key, setK] = useState("");
  const [model, setM] = useState(MODELS[0]);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setK(getKey());
    setM(getModel());
    setSaved(!!getKey());
  }, []);

  return (
    <form className="keybar" autoComplete="off" onSubmit={(e) => { e.preventDefault(); setKey(key.trim()); setSaved(!!key.trim()); }}>
      <input
        type="password"
        name="groq-key"
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        placeholder="Groq API key (gsk_…)"
        value={key}
        onChange={(e) => { setK(e.target.value); setSaved(false); }}
      />
      <button type="submit">{saved ? "Saved ✓" : "Save key"}</button>
      <select name="model" value={model} onChange={(e) => { setM(e.target.value); setModel(e.target.value); }}>
        {MODELS.map((m) => <option key={m}>{m}</option>)}
      </select>
      <span className="muted small">Key stays in your browser. Get one at console.groq.com</span>
    </form>
  );
}
