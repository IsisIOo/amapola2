import React from "react";

function OtraVista({ usuario }) {
  return (
    <div style={{ padding: "20px" }}>
      <h2>Bienvenido</h2>
      <p>Usuario: <strong>{usuario.nombre}</strong></p>
    </div>
  );
}

export default OtraVista;
