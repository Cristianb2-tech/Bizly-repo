// src/components/Devolucion.jsx
import { useState, useEffect, useContext, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { EmpresaContext } from '../context/EmpresaContext';
import { API_URL } from '../config/api';
import '../styles_components/Devolucion.css'; 

const OPCIONES_RESOLUCION = [
  {
    value: 'reembolso_dinero',
    label: 'Devolución de dinero (Reembolso)',
    montoLabel: 'Monto a reembolsar ($):',
    ticketTotalLabel: 'REEMBOLSO TOTAL',
    badge: 'Reembolso',
    tone: 'reembolso',
  },
  {
    value: 'cambio_producto',
    label: 'Cambio por otro producto (valor similar)',
    montoLabel: 'Valor del producto ($):',
    ticketTotalLabel: 'VALOR DEL CAMBIO',
    badge: 'Cambio',
    tone: 'cambio',
  },
  {
    value: 'bono_credito',
    label: 'Bono / Saldo a favor por el valor del producto',
    montoLabel: 'Valor del bono ($):',
    ticketTotalLabel: 'BONO / SALDO A FAVOR',
    badge: 'Bono / Saldo',
    tone: 'bono',
  },
];

const obtenerInfoResolucion = (valor) => {
  const limpio = String(valor || 'reembolso_dinero').trim().toLowerCase();
  return OPCIONES_RESOLUCION.find((op) => op.value === limpio) || OPCIONES_RESOLUCION[0];
};

const Devolucion = () => {
  const { usuario } = useContext(AuthContext) || {};
  const { nombreEmpresa } = useContext(EmpresaContext) || {};

  const [formData, setFormData] = useState({
    id_venta: '',
    id_producto: '',
    cantidad: 1,
    motivo: '',
    monto_reembolso: '',
    dar_de_baja: 'no',
    tipo_resolucion: 'reembolso_dinero',
  });

  const [productosVenta, setProductosVenta] = useState([]);
  const [precioProducto, setPrecioProducto] = useState(0);
  const [maxCantidad, setMaxCantidad] = useState(1); 
  const [ticketDevolucion, setTicketDevolucion] = useState(null);
  const [ultimasDevoluciones, setUltimasDevoluciones] = useState([]);

  const resolucionActual = obtenerInfoResolucion(formData.tipo_resolucion);

  const cargarUltimasDevoluciones = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/devoluciones/informe`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const lista = Array.isArray(data.detalle) ? data.detalle : [];
        setUltimasDevoluciones(lista.slice(0, 4));
      }
    } catch {
      // Silencioso para panel de apoyo
    }
  }, []);

  useEffect(() => {
    cargarUltimasDevoluciones();
  }, [cargarUltimasDevoluciones]);

  useEffect(() => {
    if (precioProducto > 0 && formData.cantidad > 0) {
      const total = (precioProducto * formData.cantidad).toFixed(2);
      setFormData(prev => ({ ...prev, monto_reembolso: total }));
    } else {
      setFormData(prev => ({ ...prev, monto_reembolso: '' }));
    }
  }, [precioProducto, formData.cantidad]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'cantidad' && value > maxCantidad) {
      alert(`Solo puedes devolver un máximo de ${maxCantidad} unidades de este producto.`);
      return;
    }
    setFormData({ ...formData, [name]: value });
  };

  const buscarDetalleVenta = async () => {
    if (!formData.id_venta) return;

    try {
      const response = await fetch(`${API_URL}/api/ventas/${formData.id_venta}/productos`);
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        setProductosVenta(data);
      } else if (response.status === 400) {
        alert(`⚠️ ${data.mensaje}`);
        setProductosVenta([]);
        setPrecioProducto(0);
      } else {
        alert('⚠️ No se encontró la factura.');
        setProductosVenta([]);
        setPrecioProducto(0);
      }
    } catch (error) {
      console.error('Error buscando la factura:', error);
    }
  };

  const handleProductoSelect = (e) => {
    const idProd = e.target.value;
    const producto = productosVenta.find(p => p.id_producto.toString() === idProd);
    
    if (producto) {
      setPrecioProducto(producto.precio);
      setMaxCantidad(producto.cantidad);
      setFormData({ ...formData, id_producto: idProd, cantidad: 1 });
    } else {
      setPrecioProducto(0);
      setMaxCantidad(1);
      setFormData({ ...formData, id_producto: '', cantidad: 1 });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const payload = {
      ...formData,
      id_usuario: usuario?.id || 1,
      dar_de_baja: formData.dar_de_baja === 'si',
      tipo_resolucion: formData.tipo_resolucion || 'reembolso_dinero',
    };

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/devoluciones`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        alert(`✅ ${data.mensaje || 'El ajuste de devolución se realizó con éxito.'}`);
        
        if (data.ticket) {
          setTicketDevolucion(data.ticket);
        }

        setFormData({
          id_venta: '',
          id_producto: '',
          cantidad: 1,
          motivo: '',
          monto_reembolso: '',
          dar_de_baja: 'no',
          tipo_resolucion: 'reembolso_dinero',
        });
        setProductosVenta([]);
        setPrecioProducto(0);
        setMaxCantidad(1);
        cargarUltimasDevoluciones();
      } else {
        alert(`❌ Error al procesar: ${data.error || 'Revisa los datos'}`);
      }
    } catch (error) {
      console.error('Error en la solicitud:', error);
      alert('❌ Error crítico: No se pudo conectar con el servidor.');
    }
  };

  return (
    <div className="admin-container">
      <main className="main-content" style={{ position: 'relative' }}>
        <div className="bizly-page-container">
          <div className="page-header">
            <div className="breadcrumbs">Bizly / Devoluciones</div>
            <h1>Registro de Devoluciones</h1>
            <p className="subtitle">Ingresa los datos para procesar el reembolso y generar la nota de crédito.</p>
          </div>

          <div className="bizly-dev-grid">
            {/* COLUMNA IZQUIERDA (1.25fr): FORMULARIO DE DEVOLUCIÓN */}
            <div className="devolucion-card">
              <form onSubmit={handleSubmit} className="devolucion-form">
                <div className="form-row">
                  <div className="form-group">
                    <label>ID de la Venta (Factura): <span>*</span></label>
                    <input 
                      type="text" 
                      name="id_venta" 
                      className="bizly-input" 
                      value={formData.id_venta} 
                      onChange={handleChange} 
                      onBlur={buscarDetalleVenta}
                      placeholder="Ej: FAC-000001"
                      required 
                    />
                  </div>

                  <div className="form-group">
                    <label>Producto a devolver: <span>*</span></label>
                    <select 
                      name="id_producto" 
                      className="bizly-input" 
                      value={formData.id_producto} 
                      onChange={handleProductoSelect} 
                      required
                      disabled={productosVenta.length === 0}
                    >
                      <option value="">Selecciona un producto...</option>
                      {productosVenta.map((prod) => (
                        <option key={prod.id_producto} value={prod.id_producto}>
                          {prod.nombre_producto} (Disponibles: {prod.cantidad})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Cantidad a devolver (Máx {maxCantidad}): <span>*</span></label>
                    <input 
                      type="number" 
                      name="cantidad" 
                      className="bizly-input" 
                      value={formData.cantidad} 
                      onChange={handleChange} 
                      min="1" 
                      max={maxCantidad}
                      required 
                    />
                  </div>

                  <div className="form-group">
                    <label>{resolucionActual.montoLabel} <span>*</span></label>
                    <input 
                      type="number" 
                      step="0.01" 
                      name="monto_reembolso" 
                      className="bizly-input bizly-input-readonly" 
                      value={formData.monto_reembolso} 
                      readOnly 
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Tipo de resolución / Acuerdo con el cliente: <span>*</span></label>
                  <select
                    name="tipo_resolucion"
                    className="bizly-input"
                    value={formData.tipo_resolucion}
                    onChange={handleChange}
                    required
                  >
                    {OPCIONES_RESOLUCION.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Estado del producto post-devolución: <span>*</span></label>
                  <select 
                    name="dar_de_baja" 
                    className="bizly-input" 
                    value={formData.dar_de_baja} 
                    onChange={handleChange}
                  >
                    <option value="no">Buen estado (Regresa a inventario para venta)</option>
                    <option value="si">Dañado / Defectuoso (Dar de baja)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Motivo de la devolución: <span>*</span></label>
                  <textarea 
                    name="motivo" 
                    className="bizly-input textarea-motivo" 
                    value={formData.motivo} 
                    onChange={handleChange} 
                    rows="3" 
                    required 
                  />
                </div>

                <button type="submit" className="btn-primary-dev">
                  Procesar Devolución
                </button>
              </form>
            </div>

            {/* COLUMNA DERECHA (0.75fr): PANEL DE APOYO Y CONTEXTO */}
            <aside className="bizly-dev-aside" aria-label="Guía e historial reciente de devoluciones">
              <section className="bizly-dev-side-card">
                <div className="bizly-dev-side-head">
                  <h2 className="bizly-dev-side-title">Guía rápida de impacto</h2>
                </div>
                <div className="bizly-dev-impact-list">
                  <div className="bizly-dev-impact-item">
                    <span className="bizly-dev-badge bizly-dev-badge-ok">✓ Buen estado → Reingresa al stock</span>
                    <p>
                      Las unidades devueltas en óptimas condiciones se suman automáticamente al inventario disponible para futuras ventas.
                    </p>
                  </div>
                  <div className="bizly-dev-impact-item">
                    <span className="bizly-dev-badge bizly-dev-badge-danger">! Dañado / Defectuoso → Baja de inventario</span>
                    <p>
                      El reembolso se registra en caja y reportes, pero el producto NO vuelve al stock vendible y queda registrado como baja.
                    </p>
                  </div>
                </div>
              </section>

              <section className="bizly-dev-side-card">
                <div className="bizly-dev-side-head">
                  <h2 className="bizly-dev-side-title">Últimas devoluciones</h2>
                  <Link to="/reportes?tab=devoluciones" className="bizly-dev-side-link">
                    Ver informe →
                  </Link>
                </div>

                {ultimasDevoluciones.length === 0 ? (
                  <div className="bizly-dev-recent-empty">
                    <p>No hay devoluciones recientes registradas todavía.</p>
                    <Link to="/reportes?tab=devoluciones" className="bizly-dev-side-link">
                      Ir al informe de devoluciones →
                    </Link>
                  </div>
                ) : (
                  <ul className="bizly-dev-recent-list">
                    {ultimasDevoluciones.map((dev) => {
                      const infoRes = obtenerInfoResolucion(dev.tipo_resolucion);
                      return (
                        <li key={dev.id} className="bizly-dev-recent-item">
                          <div className="bizly-dev-recent-info">
                            <div className="bizly-dev-recent-top">
                              <span className="bizly-dev-recent-name" title={dev.producto}>
                                {dev.producto}
                              </span>
                              <span
                                className={`bizly-dev-res-badge is-${infoRes.tone}`}
                                title={infoRes.label}
                              >
                                {infoRes.badge}
                              </span>
                            </div>
                            <span className="bizly-dev-recent-meta">
                              {dev.fecha ? new Date(dev.fecha).toLocaleDateString('es-CO') : 'Reciente'} · {dev.cantidad} uds.
                            </span>
                          </div>
                          <span className="bizly-dev-recent-amount">
                            -$ {Number(dev.valor || 0).toLocaleString('es-CO')}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </div>

        {/* MODAL DE LA FACTURA DE DEVOLUCIÓN COMPLETA */}
        {ticketDevolucion && (() => {
          const infoTicketRes = obtenerInfoResolucion(
            ticketDevolucion.tipo_resolucion || ticketDevolucion.item_devuelto?.tipo_resolucion
          );
          return (
          <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
            <div className="ticket-impresion" style={{ backgroundColor: '#fff', padding: '30px', borderRadius: '8px', width: '380px', color: '#000', fontFamily: 'monospace' }}>
              
              <div style={{ textAlign: 'center', borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px' }}>
                <h2>{nombreEmpresa || 'Bizly'}</h2>
                <p style={{ margin: '5px 0' }}>NIT: 900.123.456-7</p>
                <p style={{ margin: '5px 0' }}><strong>FACTURA DE DEVOLUCIÓN No. {ticketDevolucion.num_comprobante}</strong></p>
                <p style={{ margin: '5px 0' }}>Fac. Afectada: {ticketDevolucion.num_factura_origen}</p>
                <p style={{ margin: '5px 0' }}>Resolución: {infoTicketRes.badge}</p>
                <p style={{ margin: '5px 0' }}>Fecha: {ticketDevolucion.fecha}</p>
                <p style={{ margin: '5px 0' }}>Cajero: {usuario?.nombre || 'Admin'}</p>
              </div>

              <div style={{ borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px', fontSize: '0.9em' }}>
                <p style={{ margin: '3px 0' }}>Cliente: {ticketDevolucion.cliente.nombre}</p>
                {ticketDevolucion.cliente.documento && <p style={{ margin: '3px 0' }}>Doc: {ticketDevolucion.cliente.documento}</p>}
                {ticketDevolucion.cliente.telefono && <p style={{ margin: '3px 0' }}>Tel: {ticketDevolucion.cliente.telefono}</p>}
                {ticketDevolucion.cliente.direccion && <p style={{ margin: '3px 0' }}>Dir: {ticketDevolucion.cliente.direccion}</p>}
              </div>

              {/* Sección: Producto Devuelto */}
              <div style={{ borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px' }}>
                <p style={{ fontWeight: 'bold', margin: '0 0 10px 0', fontSize: '0.9em' }}>DETALLE DE DEVOLUCIÓN</p>
                <table style={{ width: '100%', textAlign: 'left', fontSize: '0.9em' }}>
                  <thead>
                    <tr>
                      <th>Cant.</th>
                      <th>Producto</th>
                      <th style={{ textAlign: 'right' }}>Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>-{ticketDevolucion.item_devuelto.cantidad}</td>
                      <td>{ticketDevolucion.item_devuelto.nombre.length > 15 ? `${ticketDevolucion.item_devuelto.nombre.substring(0, 15)}...` : ticketDevolucion.item_devuelto.nombre}</td>
                      <td style={{ textAlign: 'right' }}>-$ {Number(ticketDevolucion.item_devuelto.reembolso).toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Sección: Productos Restantes */}
              {ticketDevolucion.items_restantes.length > 0 && (
                <div style={{ borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px' }}>
                  <p style={{ fontWeight: 'bold', margin: '0 0 10px 0', fontSize: '0.9em' }}>SALDO DE PRODUCTOS EN FACTURA</p>
                  <table style={{ width: '100%', textAlign: 'left', fontSize: '0.9em' }}>
                    <thead>
                      <tr>
                        <th>Cant.</th>
                        <th>Producto</th>
                        <th style={{ textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ticketDevolucion.items_restantes.map((item, idx) => (
                        <tr key={idx}>
                          <td>{item.cantidad_restante}</td>
                          <td>{item.nombre.length > 15 ? `${item.nombre.substring(0, 15)}...` : item.nombre}</td>
                          <td style={{ textAlign: 'right' }}>$ {(item.cantidad_restante * item.precio).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ textAlign: 'right', fontSize: '1.1em', fontWeight: 'bold', marginBottom: '20px' }}>
                <p style={{ color: '#ef4444' }}>{infoTicketRes.ticketTotalLabel}: $ {Number(ticketDevolucion.item_devuelto.reembolso).toLocaleString()}</p>
              </div>

              <div className="no-print" style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => window.print()} style={{ flex: 1, padding: '10px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>🖨️ Imprimir</button>
                <button onClick={() => setTicketDevolucion(null)} style={{ flex: 1, padding: '10px', backgroundColor: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>Cerrar</button>
              </div>
            </div>
          </div>
          );
        })()}

      </main>
    </div>
  );
};

export default Devolucion;