import { useEffect, useState } from "react";
import EditUserModal from "../components/EditUserModal";

export default function Usuarios() {
const [usuarios, setUsuarios] = useState([]);
const [loading, setLoading] = useState(true);
const [showCreate, setShowCreate] = useState(false);

const cargarUsuarios = async () => {
    setLoading(true);
    try {
    const res = await fetch("http://127.0.0.1:5000/usuarios");
    const data = await res.json();
    setUsuarios(Array.isArray(data) ? data : []);
    } catch (e) {
    console.error(e);
    setUsuarios([]);
    } finally {
    setLoading(false);
    }
};

useEffect(() => { cargarUsuarios(); }, []);

return (
    <div style={{ padding: 20 }}>
    <header style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
        <h2 style={{ margin:0 }}>Usuarios</h2>
        <button
        onClick={() => setShowCreate(true)}
        style={{ background:"#e63e7c", border:"none", color:"#fff",
                borderRadius:8, padding:"8px 12px", fontWeight:600, cursor:"pointer" }}
        >
        + Nuevo usuario
        </button>
    </header>

    {loading ? (
        <p>Cargando...</p>
    ) : (
        <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
            <tr>
                {["id","nombre","email","perfil","contrasena"].map((h)=>(
                <th key={h} style={thStyle}>{h}</th>
                ))}
            </tr>
            </thead>
            <tbody>
            {usuarios.map((u)=>(
                <tr key={u.id ?? u.email}>
                <td style={tdStyle}>{u.id}</td>
                <td style={tdStyle}>{u.nombre}</td>
                <td style={tdStyle}>{u.email}</td>
                <td style={tdStyle}>{u.perfil}</td>
                <td style={tdStyle}>{u.contrasena}</td>
                </tr>
            ))}
            </tbody>
        </table>
        </div>
    )}

    {showCreate && (
        <EditUserModal
            user={{ nombre: "", email: "", perfil: "", contrasena: "" }}
            onClose={() => setShowCreate(false)}
            onSaved={async (nuevoUsuario) => {
                try {
                    const res = await fetch("http://127.0.0.1:5000/usuarios", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(nuevoUsuario),
                    });
                    if (!res.ok) throw new Error("No se pudo crear el usuario");
                    setShowCreate(false);
                    cargarUsuarios();
                } catch (e) {
                    alert(e.message || "Error al crear usuario");
                }
            }}
        />
    )}
    </div>
);
}

const thStyle = { textAlign:"left", padding:"10px", borderBottom:"1px solid #dcdcdc", background:"#f7f7f9", fontWeight:700 };
const tdStyle = { padding:"10px", borderBottom:"1px solid #eee" };
