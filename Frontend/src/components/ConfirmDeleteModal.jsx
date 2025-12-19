import React from 'react';

export default function ConfirmDeleteModal({ email, onCancel, onConfirm }) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <h3 style={{ marginTop: 0 }}>Confirmar eliminación</h3>
        <p>¿Estás seguro de que quieres eliminar el usuario <strong>{email}</strong>? Esta acción no se puede deshacer.</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
          <button
            className="btn btn-danger"
            onClick={() => {
              try { onConfirm && onConfirm(); } catch (e) { console.warn('onConfirm error', e); }
            }}
          >Eliminar</button>
        </div>
      </div>
    </div>
  );
}
