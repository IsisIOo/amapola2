import React, { createContext, useContext, useState } from "react";

const UiContext = createContext(null);

export function UiProvider({ children }) {
  const [title, setTitle] = useState("Inventario");
  return (
    <UiContext.Provider value={{ title, setTitle }}>
      {children}
    </UiContext.Provider>
  );
}

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error("useUi debe usarse dentro de UiProvider");
  return ctx;
}