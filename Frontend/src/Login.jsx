import { useState } from "react";
import { apiFetch } from "./api";
import "./login.css";
import logo from "./assets/logo-amapolas.png";

function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await apiFetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, contrasena }),
      });

      const data = await res.json();
      
      if (res.ok && data.success) {
        // Ahora data.usuario viene con el ID correctamente
        onLogin(data.usuario);
      } else {
        setError(data.error || "Error en login");
      }
    } catch (err) {
      setError("No se pudo conectar al servidor");
      console.error("Login error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-bg">
      <header className="login-header">
        <img src={logo} alt="Colegio Amapolas" className="logo" />
        <h1>
          <span>Inventario</span>
          <br/>
          <strong>Colegio Amapolas</strong>
        </h1>
      </header>

      <main className="cardINICIO">
        <h2 className="card-title">Iniciar Sesión</h2>

        <form onSubmit={handleSubmit} className="form">
          <label className="field">
            <span>Correo</span>
            <input
              type="email"
              placeholder="correo@colegio.cl"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </label>

          <label className="field">
            <span>Contraseña</span>
            <input
              type="password"
              placeholder="••••••••"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              required
              disabled={loading}
            />
          </label>

          <button 
            type="submit" 
            className="btn"
            disabled={loading}
          >
            {loading ? "Ingresando..." : "Ingresar"}
          </button>
        </form>

        {error && <p className="error">{error}</p>}

        <p className="footnote">
          © {new Date().getFullYear()} Colegio Amapolas — Gestión de materiales
        </p>
      </main>
    </div>
  );
}

export default Login;