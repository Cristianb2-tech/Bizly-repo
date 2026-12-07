// src/components/Ventas.jsx
import { useState, useEffect, useContext, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { EmpresaContext } from '../context/EmpresaContext';
import { API_URL } from '../config/api';
import '../styles_components/Dashboard.css';
import '../styles_components/ventas.css';

function Ventas() {
  const navigate = useNavigate();
  const { usuario } = useContext(AuthContext);
  const { nombreEmpresa } = useContext(EmpresaContext);

  const [productos, setProductos] = useState([]);
  const [carrito, setCarrito] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState('Todas');
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [abonoInicial, setAbonoInicial] = useState('');
  const [montoRecibido, setMontoRecibido] = useState('');
  const [mostrarCampoBono, setMostrarCampoBono] = useState(false);
  const [facturaBonoInput, setFacturaBonoInput] = useState('');
  const [bonoAplicado, setBonoAplicado] = useState(null);
  const [validandoBono, setValidandoBono] = useState(false);
  const [errorBono, setErrorBono] = useState('');
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const [clientes, setClientes] = useState([]);
  const [idCliente, setIdCliente] = useState('');
  const [buscaCliente, setBuscaCliente] = useState('');
  const [facturaGenerada, setFacturaGenerada] = useState(null);

  // Feedback inline (reemplaza alert() y notifica escaneos)
  const [feedbackPos, setFeedbackPos] = useState(null);
  const [errorCobro, setErrorCobro] = useState('');
  const searchInputRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const ultimoInputTimeRef = useRef(0);
  const contadorTeclasRapidasRef = useRef(0);

  const mostrarFeedbackPos = (tipo, texto, duracionMs = 3200) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setFeedbackPos({ tipo, texto });
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackPos(null);
    }, duracionMs);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // --- LEYENDO EL TIPO DE NEGOCIO ---
  const tipoNegocio = localStorage.getItem('tipo_negocio') || 'general';

  // --- TEXTOS DINÁMICOS SEGÚN NEGOCIO ---
  const getTextos = () => {
    switch(tipoNegocio) {
      case 'tecnologia': return { placeholder: 'Escanear código de barras o buscar dispositivo, marca, IMEI...', noResult: 'No se encontraron dispositivos.' };
      case 'supermercado': return { placeholder: 'Escanear código de barras o buscar artículo, marca...', noResult: 'No se encontraron artículos.' };
      case 'farmacia': return { placeholder: 'Escanear código de barras o buscar medicamento, lote...', noResult: 'No se encontraron medicamentos.' };
      case 'ropa': return { placeholder: 'Escanear código de barras o buscar prenda, talla, color...', noResult: 'No se encontraron prendas.' };
      case 'ferreteria': return { placeholder: 'Escanear código de barras o buscar material, herramienta...', noResult: 'No se encontraron materiales.' };
      default: return { placeholder: 'Escanear código de barras o buscar producto por nombre / SKU...', noResult: 'No se encontraron productos.' };
    }
  };
  const textosDinamicos = getTextos();

  const clienteActual = idCliente
    ? clientes.find(c => String(c.id) === String(idCliente)) || null
    : null;

  const nombreCliente = (c) =>
    [c.nombre, c.apellido].filter(Boolean).join(' ').trim() || c.razon_social || c.nombre_completo || 'Sin nombre';

  const documentoCliente = (c) => c.documento || c.nit || c.cedula || c.identificacion || '';

  const obtenerProductos = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/productos`, {
        headers: { 'Authorization': token ? `Bearer ${token}` : '' }
      });
      if (response.ok) {
        const data = await response.json();
        setProductos(Array.isArray(data) ? data : data.productos || []);
      }
    } catch (error) {
      console.error('Error al cargar productos:', error);
    } finally {
      setCargando(false);
    }
  };

  const obtenerClientes = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/clientes`, {
        headers: { 'Authorization': token ? `Bearer ${token}` : '' }
      });
      
      if (response.ok) {
        const data = await response.json();
        const lista = Array.isArray(data) ? data : data.clientes || [];
        setClientes(lista);
      } else {
        setClientes([]);
      }
    } catch (error) {
      console.error('Error al cargar clientes:', error);
      setClientes([]);
    }
  };

  useEffect(() => {
    obtenerProductos();
    obtenerClientes();
  }, []);

  const handleBuscarCliente = (e) => {
    const texto = e.target.value;
    setBuscaCliente(texto);
    setErrorCobro('');

    if (!texto.trim()) {
      setIdCliente('');
      return;
    }

    const filtrados = clientes.filter(c => {
      const busquedaTexto = `${nombreCliente(c)} ${documentoCliente(c)}`.toLowerCase();
      return busquedaTexto.includes(texto.toLowerCase());
    });

    if (filtrados.length > 0) {
      setIdCliente(String(filtrados[0].id));
    } else {
      setIdCliente('');
    }
  };

  const clientesFiltrados = clientes.filter(c => {
    const texto = `${nombreCliente(c)} ${documentoCliente(c)}`.toLowerCase();
    return texto.includes(buscaCliente.toLowerCase());
  });

  const esSinControlStock = (item) =>
    Number(item?.maneja_stock ?? 1) === 0 ||
    String(item?.tipo_item || '').toLowerCase() === 'servicio';

  const agregarAlCarrito = (producto, desdeEscaner = false) => {
    const sinStock = esSinControlStock(producto);
    if (!sinStock && producto.stock_actual <= 0) {
      mostrarFeedbackPos('error', `Sin stock disponible para "${producto.nombre}".`);
      return false;
    }
    const existe = carrito.find(item => item.id === producto.id);
    if (existe) {
      if (!sinStock && existe.cantidad >= producto.stock_actual) {
        mostrarFeedbackPos('error', `Límite de stock alcanzado (${producto.stock_actual}) para "${producto.nombre}".`);
        return false;
      }
      setCarrito(carrito.map(item => item.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item));
    } else {
      setCarrito([...carrito, { ...producto, cantidad: 1 }]);
    }
    setErrorCobro('');
    if (desdeEscaner) {
      mostrarFeedbackPos('ok', `Escaneado: ${producto.nombre} (+1 unidad)`);
    }
    return true;
  };

  const handleCambioBusqueda = (e) => {
    const ahora = Date.now();
    const delta = ahora - ultimoInputTimeRef.current;
    if (delta > 0 && delta < 65) {
      contadorTeclasRapidasRef.current += 1;
    } else {
      contadorTeclasRapidasRef.current = 0;
    }
    ultimoInputTimeRef.current = ahora;
    setBusqueda(e.target.value);
  };

  const handleKeyDownBusqueda = (e) => {
    if (e.key !== 'Enter') return;
    const termino = busqueda.trim();
    if (!termino) return;

    e.preventDefault();
    const terminoLower = termino.toLowerCase();

    // 1. Coincidencia exacta por SKU / código de barras
    const matchExacto = productos.find(
      (p) => p.codigo && String(p.codigo).trim().toLowerCase() === terminoLower
    );

    if (matchExacto) {
      const agregado = agregarAlCarrito(matchExacto, true);
      if (agregado) {
        setBusqueda('');
        contadorTeclasRapidasRef.current = 0;
      }
      requestAnimationFrame(() => searchInputRef.current?.focus());
      return;
    }

    // 2. Si fue entrada rápida tipo escáner o solo hay 1 coincidencia exacta en nombre
    const fueEscaneoRapido = contadorTeclasRapidasRef.current >= 3;
    if (!fueEscaneoRapido && productosFiltrados.length === 1) {
      const unico = productosFiltrados[0];
      if (String(unico.nombre || '').trim().toLowerCase() === terminoLower) {
        const agregado = agregarAlCarrito(unico, true);
        if (agregado) setBusqueda('');
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }
    }

    mostrarFeedbackPos('error', `No se encontró un producto con código exacto "${termino}".`);
    contadorTeclasRapidasRef.current = 0;
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  };

  const cambiarCantidad = (id, delta) => {
    setCarrito(carrito.map(item => {
      if (item.id === id) {
        const nuevaCantidad = item.cantidad + delta;
        if (!esSinControlStock(item) && nuevaCantidad > item.stock_actual) {
          mostrarFeedbackPos('error', `Límite de stock alcanzado (${item.stock_actual}) para "${item.nombre}".`);
          return item;
        }
        return nuevaCantidad > 0 ? { ...item, cantidad: nuevaCantidad } : item;
      }
      return item;
    }));
  };

  const eliminarItem = (id) => {
    const restante = carrito.filter(item => item.id !== id);
    setCarrito(restante);
    if (restante.length === 0) {
      setMontoRecibido('');
      setBonoAplicado(null);
      setFacturaBonoInput('');
      setErrorBono('');
      setMostrarCampoBono(false);
    }
  };

  const subtotalVenta = carrito.reduce((acc, item) => acc + (item.precio_venta * item.cantidad), 0);
  const descuentoBono = bonoAplicado ? Math.min(Number(bonoAplicado.monto || 0), subtotalVenta) : 0;
  const totalAPagar = Math.max(0, subtotalVenta - descuentoBono);
  const esRedencionCero = Boolean(bonoAplicado) && totalAPagar === 0;

  const esCredito = metodoPago === 'credito' && !esRedencionCero;
  const esEfectivo = metodoPago === 'Efectivo' && !esRedencionCero;
  const abonoInicialNum = esCredito ? Math.max(Number(abonoInicial) || 0, 0) : totalAPagar;
  const saldoPendienteProyectado = esCredito ? Math.max(totalAPagar - abonoInicialNum, 0) : 0;

  const tieneMontoRecibido = esEfectivo && String(montoRecibido).trim() !== '';
  const montoRecibidoNum = tieneMontoRecibido ? Number(montoRecibido) : null;
  const montoRecibidoValido = tieneMontoRecibido && !Number.isNaN(montoRecibidoNum) && montoRecibidoNum >= 0;
  const montoInsuficiente = esEfectivo && tieneMontoRecibido && (!montoRecibidoValido || montoRecibidoNum < totalAPagar);
  const vueltasCalculadas = esEfectivo && montoRecibidoValido && montoRecibidoNum >= totalAPagar
    ? montoRecibidoNum - totalAPagar
    : 0;
  const faltanteCalculado = esEfectivo && tieneMontoRecibido
    ? Math.max(totalAPagar - (montoRecibidoValido ? montoRecibidoNum : 0), 0)
    : 0;

  const etiquetaBono = bonoAplicado
    ? bonoAplicado.tipo_resolucion === 'cambio_producto'
      ? 'Cambio'
      : 'Bono'
    : 'Bono';

  const aplicarBonoDevolucion = async () => {
    const codigo = facturaBonoInput.trim();
    if (!codigo) {
      setErrorBono('Ingresa el número de factura de la devolución (ej. FAC-000001).');
      return;
    }

    setValidandoBono(true);
    setErrorBono('');
    setErrorCobro('');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/devoluciones/validar/${encodeURIComponent(codigo)}`, {
        method: 'GET',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
        },
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        setBonoAplicado(data);
        setFacturaBonoInput('');
        setMontoRecibido('');
        setAbonoInicial('');
        setErrorBono('');
      } else {
        setErrorBono(data.error || 'No hay bono/cambio disponible para esa factura.');
      }
    } catch (error) {
      console.error('Error validando bono de devolución:', error);
      setErrorBono('No se pudo conectar con el servidor para validar la factura.');
    } finally {
      setValidandoBono(false);
    }
  };

  const quitarBono = () => {
    setBonoAplicado(null);
    setErrorBono('');
    setMontoRecibido('');
    setErrorCobro('');
  };

  const procesarVenta = async () => {
    setErrorCobro('');
    if (carrito.length === 0) {
      setErrorCobro('Agrega al menos un producto o servicio al carrito antes de cobrar.');
      return;
    }

    if (esCredito && !idCliente) {
      setErrorCobro('Para registrar una venta a Crédito / Fiado debes seleccionar un cliente.');
      return;
    }

    if (esCredito && abonoInicialNum > totalAPagar) {
      setErrorCobro(`El abono inicial no puede superar el total a pagar ($ ${totalAPagar.toLocaleString()}).`);
      return;
    }

    if (montoInsuficiente) {
      setErrorCobro(`El monto recibido es insuficiente. Faltan $ ${faltanteCalculado.toLocaleString()}.`);
      return;
    }

    const payload = {
      id_cliente: idCliente && !isNaN(Number(idCliente)) ? Number(idCliente) : null,
      id_usuario: usuario?.id || 1,
      total: totalAPagar,
      metodo_pago: esRedencionCero ? 'Efectivo' : metodoPago,
      es_credito: esCredito,
      abono_inicial: esCredito ? abonoInicialNum : totalAPagar,
      id_devolucion_aplicada: bonoAplicado ? bonoAplicado.id : null,
      carrito: carrito
    };

    setProcesando(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/ventas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        const resData = await response.json();
        const numeroFactura = resData.numero_factura
          ? resData.numero_factura
          : resData.id_venta
            ? String(resData.id_venta).padStart(6, '0')
            : String(Math.floor(Math.random() * 1000000)).padStart(6, '0');

        setFacturaGenerada({
          numero: numeroFactura,
          fecha: new Date().toLocaleString(),
          cajero: `${usuario?.nombre || 'Admin'} ${usuario?.apellido || ''}`,
          cliente: clienteActual
            ? {
                nombre: nombreCliente(clienteActual),
                documento: documentoCliente(clienteActual),
                telefono: clienteActual.telefono || '',
                direccion: clienteActual.direccion || ''
              }
            : {
                nombre: 'Cliente general',
                documento: '',
                telefono: '',
                direccion: ''
              },
          items: [...carrito],
          subtotal: subtotalVenta,
          descuentoBono: descuentoBono,
          bonoFacturaOrigen: bonoAplicado?.numero_factura || null,
          bonoEtiqueta: bonoAplicado ? etiquetaBono : null,
          total: totalAPagar,
          metodo: esRedencionCero
            ? `${etiquetaBono} / Redención`
            : esCredito
              ? 'Crédito / Fiado'
              : metodoPago,
          esCredito,
          abonoInicial: esCredito ? abonoInicialNum : totalAPagar,
          saldoPendiente: esCredito ? saldoPendienteProyectado : 0,
          montoRecibido: esEfectivo && tieneMontoRecibido && montoRecibidoValido ? montoRecibidoNum : null,
          vueltas: esEfectivo && tieneMontoRecibido && montoRecibidoValido ? vueltasCalculadas : null,
        });

        setCarrito([]);
        setIdCliente('');
        setBuscaCliente('');
        setAbonoInicial('');
        setMontoRecibido('');
        setBonoAplicado(null);
        setFacturaBonoInput('');
        setErrorBono('');
        setMostrarCampoBono(false);
        setMetodoPago('Efectivo');
        setErrorCobro('');
        obtenerProductos();
        obtenerClientes();
      } else {
        const errorData = await response.json().catch(() => ({}));
        setErrorCobro(errorData.error || errorData.mensaje || 'No se pudo procesar la venta. Verifica los datos.');
      }
    } catch (error) {
      console.error("Error de conexión:", error);
      setErrorCobro('No se pudo conectar con el servidor. Intenta de nuevo.');
    } finally {
      setProcesando(false);
    }
  };

  const categoriasUnicas = ['Todas', ...new Set(productos.map(p => p.categoria || 'General'))];

  const productosFiltrados = Array.isArray(productos) ? productos.filter(p => {
    const coincideTexto = (p.nombre && p.nombre.toLowerCase().includes(busqueda.toLowerCase())) ||
                          (p.codigo && p.codigo.toLowerCase().includes(busqueda.toLowerCase()));
    const categoriaProducto = p.categoria || 'General';
    const coincideCategoria = categoriaSeleccionada === 'Todas' || categoriaProducto === categoriaSeleccionada;

    return coincideTexto && coincideCategoria;
  }) : [];

  return (
    <div className="admin-container">
      <main className="main-content" style={{ position: 'relative' }}>
        <div className="bizly-page-container bizly-pos-layout">
          {/* Catálogo de Productos */}
          <div className="bizly-pos-catalog">
            <header className="top-header bizly-pos-header">
              <div>
                <div className="breadcrumbs">Bizly / Ventas</div>
                <h1>Punto de Venta (POS)</h1>
              </div>
              <div className="bizly-scanner-badge" title="Conecta tu lector USB/Bluetooth o escribe el SKU exacto y presiona Enter">
                <span className="bizly-scanner-dot" aria-hidden="true" />
                <svg className="bizly-scanner-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 5v14" />
                  <path d="M8 5v14" />
                  <path d="M12 5v14" />
                  <path d="M17 5v14" />
                  <path d="M21 5v14" />
                </svg>
                <span>Modo Escáner Activo</span>
              </div>
            </header>

            <div className="action-bar bizly-pos-action-bar">
              <div className="search-container" style={{ flex: 1 }}>
                <span className="search-icon">🔍</span>
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={textosDinamicos.placeholder}
                  className="search-input"
                  value={busqueda}
                  onChange={handleCambioBusqueda}
                  onKeyDown={handleKeyDownBusqueda}
                />
              </div>
              
              <select
                className="filter-select bizly-pos-cat-select"
                value={categoriaSeleccionada}
                onChange={(e) => setCategoriaSeleccionada(e.target.value)}
              >
                {categoriasUnicas.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {feedbackPos && (
              <div className={`bizly-pos-feedback is-${feedbackPos.tipo}`} role="status">
                <span>{feedbackPos.tipo === 'ok' ? '✓' : '⚠'}</span>
                <span>{feedbackPos.texto}</span>
              </div>
            )}

            {cargando ? (
              <p style={{ color: 'var(--text-secondary)', padding: '16px 4px' }}>Cargando catálogo...</p>
            ) : productosFiltrados.length === 0 ? (
              <div className="bizly-empty-state">
                <div className="bizly-empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="20" r="1.5" />
                    <circle cx="18" cy="20" r="1.5" />
                    <path d="M2.5 3.5h2.6l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.5l1.6-6.8H6.1" />
                  </svg>
                </div>
                <h3 className="bizly-empty-title">
                  {productos.length === 0
                    ? 'Aún no hay productos o servicios para vender'
                    : textosDinamicos.noResult}
                </h3>
                <p className="bizly-empty-desc">
                  {productos.length === 0
                    ? 'Crea tu primer producto o servicio en Inventario y aparecerá automáticamente aquí listo para facturar.'
                    : 'Prueba con otro término de búsqueda o selecciona todas las categorías.'}
                </p>
                <div className="bizly-empty-actions">
                  {productos.length === 0 ? (
                    <button
                      type="button"
                      className="bizly-empty-btn-primary"
                      onClick={() => navigate('/inventario')}
                    >
                      + Crear primer producto o servicio
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setBusqueda('');
                        setCategoriaSeleccionada('Todas');
                      }}
                    >
                      Limpiar búsqueda
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="products-grid">
                {productosFiltrados.map(producto => {
                  const sinStock = esSinControlStock(producto);
                  const agotado = !sinStock && producto.stock_actual <= 0;
                  return (
                    <div key={producto.id} className="product-card" onClick={() => agregarAlCarrito(producto)} style={{ cursor: 'pointer', border: '1px solid var(--border-color)', opacity: agotado ? 0.55 : 1 }}>
                      <div className="product-info">
                        <h4 style={{ margin: '0 0 5px 0' }}>{producto.nombre}</h4>
                        <span className="sku" style={{ fontSize: '0.8em', color: 'var(--text-secondary)' }}>{producto.codigo}</span>
                        <div className="product-price-row" style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="price" style={{ fontWeight: 'bold', color: 'var(--text-primary)' }}>$ {Number(producto.precio_venta).toLocaleString()}</span>
                          {sinStock ? (
                            <span className="stock" style={{ fontSize: '0.82em', color: 'var(--bizly-link-blue)', backgroundColor: 'var(--bizly-link-blue-soft)', padding: '2px 6px', borderRadius: '4px', textTransform: 'capitalize' }}>
                              {producto.tipo_item || 'Servicio'} · N/A
                            </span>
                          ) : (
                            <span className="stock" style={{ fontSize: '0.85em', color: agotado ? 'var(--bizly-danger)' : 'var(--bizly-success)', backgroundColor: agotado ? 'var(--bizly-danger-soft)' : 'var(--bizly-success-soft)', padding: '2px 6px', borderRadius: '4px' }}>
                              Stock: {producto.stock_actual}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Carrito */}
          <div className="cart-panel bizly-pos-cart">
            <h3 className="bizly-pos-cart-title">Resumen de Venta</h3>
            <hr className="bizly-pos-divider" />

            <div className="bizly-pos-client-block">
              <label className="bizly-pos-label">
                Cliente de esta venta {esCredito && <span className="bizly-pos-required">* Obligatorio (Crédito)</span>}
              </label>

              {clientes.length > 8 && (
                <input
                  type="text"
                  className="search-input"
                  placeholder="Buscar por nombre o documento..."
                  value={buscaCliente}
                  onChange={handleBuscarCliente}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  style={{ width: '100%', marginBottom: '8px', padding: '8px 12px' }}
                />
              )}

              <select
                className={`filter-select bizly-pos-select ${esCredito && !idCliente ? 'is-attention' : ''}`}
                value={String(idCliente)}
                onChange={(e) => {
                  setIdCliente(e.target.value);
                  setErrorCobro('');
                }}
              >
                <option value="">
                  {esCredito ? 'Selecciona un cliente para fiado...' : 'Seleccionar cliente (opcional)'}
                </option>
                {clientesFiltrados.map(c => (
                  <option key={c.id} value={c.id}>
                    {nombreCliente(c)}{documentoCliente(c) ? ` — ${documentoCliente(c)}` : ''}
                    {Number(c.saldo_pendiente || 0) > 0 ? ` (Saldo: $ ${Number(c.saldo_pendiente).toLocaleString()})` : ''}
                  </option>
                ))}
              </select>

              {clienteActual && (
                <div className="bizly-pos-client-note">
                  Se facturará a <strong>{nombreCliente(clienteActual)}</strong>
                  {Number(clienteActual.saldo_pendiente || 0) > 0 && (
                    <span className="bizly-pos-client-debt">
                      {' '}· Saldo actual: $ {Number(clienteActual.saldo_pendiente).toLocaleString()}
                    </span>
                  )}
                </div>
              )}
            </div>

            <hr className="bizly-pos-divider" />

            {carrito.length === 0 ? (
              <p className="bizly-pos-cart-empty">El carrito está vacío. Haz clic en un producto o escanea su código.</p>
            ) : (
              <div>
                <div className="bizly-pos-cart-list">
                  {carrito.map(item => (
                    <div className="cart-item" key={item.id}>
                      <div className="cart-item-info">
                        <div className="cart-item-title">{item.nombre}</div>
                        <div className="cart-item-price">$ {Number(item.precio_venta).toLocaleString()} c/u</div>
                      </div>
                      <div className="cart-actions">
                        <div className="qty-controls">
                          <button type="button" className="qty-btn" onClick={() => cambiarCantidad(item.id, -1)}>-</button>
                          <span className="qty-value">{item.cantidad}</span>
                          <button type="button" className="qty-btn" onClick={() => cambiarCantidad(item.id, 1)}>+</button>
                        </div>
                        <button type="button" className="btn-delete" onClick={() => eliminarItem(item.id)} title="Eliminar">🗑</button>
                      </div>
                    </div>
                  ))}
                </div>

                <hr className="bizly-pos-divider" />

                <div className="bizly-pos-voucher-block">
                  {bonoAplicado ? (
                    <div className="bizly-pos-voucher-applied" role="status">
                      <div className="bizly-pos-voucher-applied-info">
                        <span className="bizly-pos-voucher-applied-title">
                          {etiquetaBono} aplicado ({bonoAplicado.numero_factura}): -$ {descuentoBono.toLocaleString()}
                        </span>
                        <span className="bizly-pos-voucher-applied-sub" title={bonoAplicado.producto}>
                          Saldo disponible: $ {Number(bonoAplicado.monto || 0).toLocaleString()} · {bonoAplicado.producto}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="bizly-pos-voucher-remove"
                        onClick={quitarBono}
                        title="Quitar bono o cambio"
                        aria-label="Quitar bono o cambio"
                      >
                        ×
                      </button>
                    </div>
                  ) : mostrarCampoBono ? (
                    <div className="bizly-pos-voucher-box">
                      <div className="bizly-pos-voucher-head">
                        <label className="bizly-pos-label" htmlFor="bizly-factura-bono">
                          Redimir bono / Cambio por devolución
                        </label>
                        <button
                          type="button"
                          className="bizly-pos-voucher-close"
                          onClick={() => {
                            setMostrarCampoBono(false);
                            setErrorBono('');
                          }}
                          aria-label="Cerrar"
                        >
                          ×
                        </button>
                      </div>
                      <div className="bizly-pos-voucher-row">
                        <input
                          id="bizly-factura-bono"
                          type="text"
                          className="bizly-pos-voucher-input"
                          placeholder="Ej. FAC-000001"
                          value={facturaBonoInput}
                          onChange={(e) => {
                            setFacturaBonoInput(e.target.value);
                            if (errorBono) setErrorBono('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              aplicarBonoDevolucion();
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="bizly-pos-voucher-apply-btn"
                          onClick={aplicarBonoDevolucion}
                          disabled={validandoBono}
                        >
                          {validandoBono ? 'Validando...' : 'Aplicar'}
                        </button>
                      </div>
                      {errorBono && (
                        <div className="bizly-pos-voucher-error" role="alert">
                          ⚠ {errorBono}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="bizly-pos-voucher-toggle"
                      onClick={() => setMostrarCampoBono(true)}
                    >
                      <span>🎟 Redimir bono / Cambio por devolución</span>
                      <span>+</span>
                    </button>
                  )}
                </div>

                {!esRedencionCero && (
                  <div style={{ marginBottom: '12px' }}>
                    <label className="bizly-pos-label">Método de pago</label>
                    <select
                      className="filter-select bizly-pos-select"
                      value={metodoPago}
                      onChange={(e) => {
                        setMetodoPago(e.target.value);
                        setErrorCobro('');
                        setMontoRecibido('');
                        if (e.target.value !== 'credito') setAbonoInicial('');
                      }}
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Tarjeta">Tarjeta Débito/Crédito</option>
                      <option value="Nequi/Daviplata">Transferencia (Nequi/Daviplata)</option>
                      <option value="credito">Crédito / Fiado (Cuenta por cobrar)</option>
                    </select>
                  </div>
                )}

                {esEfectivo && (
                  <div className="bizly-pos-cash-box">
                    <div className="bizly-pos-cash-header">
                      <label className="bizly-pos-label" htmlFor="bizly-monto-recibido">
                        Paga con / Monto recibido ($)
                      </label>
                      <button
                        type="button"
                        className="bizly-pos-exact-btn"
                        onClick={() => {
                          setMontoRecibido(String(totalAPagar));
                          setErrorCobro('');
                        }}
                      >
                        Exacto
                      </button>
                    </div>
                    <input
                      id="bizly-monto-recibido"
                      type="number"
                      min="0"
                      step="100"
                      className={`bizly-pos-cash-input ${montoInsuficiente ? 'is-short' : ''}`}
                      placeholder={`Ej. ${totalAPagar} (vacío = exacto)`}
                      value={montoRecibido}
                      onChange={(e) => {
                        setMontoRecibido(e.target.value);
                        setErrorCobro('');
                      }}
                    />
                    {tieneMontoRecibido && (
                      montoInsuficiente ? (
                        <div className="bizly-pos-change-result is-short" role="alert">
                          <span>Faltan:</span>
                          <strong>$ {faltanteCalculado.toLocaleString()}</strong>
                        </div>
                      ) : (
                        <div className="bizly-pos-change-result is-change" role="status">
                          <span>Vueltas / Cambio:</span>
                          <strong>$ {vueltasCalculadas.toLocaleString()}</strong>
                        </div>
                      )
                    )}
                  </div>
                )}

                {esCredito && (
                  <div className="bizly-pos-credit-box">
                    <div className="bizly-pos-credit-header">
                      <span>Modo Crédito / Fiado</span>
                      <span className="bizly-pos-credit-pill">Requiere cliente</span>
                    </div>
                    <label className="bizly-pos-label" htmlFor="bizly-abono-inicial">
                      Abono inicial ($) <span style={{ fontWeight: 400 }}>(opcional)</span>
                    </label>
                    <input
                      id="bizly-abono-inicial"
                      type="number"
                      min="0"
                      max={totalAPagar}
                      step="100"
                      className="bizly-pos-abono-input"
                      placeholder="0"
                      value={abonoInicial}
                      onChange={(e) => {
                        setAbonoInicial(e.target.value);
                        setErrorCobro('');
                      }}
                    />
                    <div className="bizly-pos-credit-summary">
                      <div>
                        <span>Abono hoy:</span>
                        <strong>$ {Math.min(abonoInicialNum, totalAPagar).toLocaleString()}</strong>
                      </div>
                      <div className="is-balance">
                        <span>Saldo pendiente:</span>
                        <strong>$ {saldoPendienteProyectado.toLocaleString()}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {errorCobro && (
                  <div className="bizly-pos-error-banner" role="alert">
                    <span>⚠</span>
                    <span>{errorCobro}</span>
                  </div>
                )}

                {bonoAplicado && (
                  <div className="bizly-pos-summary-breakdown">
                    <div className="bizly-pos-summary-line">
                      <span>Subtotal:</span>
                      <span>$ {subtotalVenta.toLocaleString()}</span>
                    </div>
                    <div className="bizly-pos-summary-line is-discount">
                      <span>Descuento ({etiquetaBono} {bonoAplicado.numero_factura}):</span>
                      <span>-$ {descuentoBono.toLocaleString()}</span>
                    </div>
                  </div>
                )}

                <div className="bizly-pos-total-row">
                  <span>{bonoAplicado ? 'TOTAL A PAGAR:' : 'TOTAL:'}</span>
                  <span className="bizly-pos-total-value">$ {totalAPagar.toLocaleString()}</span>
                </div>

                <button
                  type="button"
                  onClick={procesarVenta}
                  className="btn-primary bizly-pos-checkout-btn"
                  disabled={procesando || montoInsuficiente}
                >
                  {procesando
                    ? 'Procesando venta...'
                    : esRedencionCero
                      ? '🎟 Confirmar Cambio / Redención ($ 0)'
                      : esCredito
                        ? '📝 Registrar Venta a Crédito'
                        : '💳 Registrar y Cobrar'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* MODAL DE FACTURA */}
        {facturaGenerada && (
          <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
            <div className="ticket-impresion" style={{ backgroundColor: '#fff', padding: '30px', borderRadius: '8px', width: '350px', color: '#000', fontFamily: 'monospace' }}>
              <div style={{ textAlign: 'center', borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px' }}>
                <h2>{nombreEmpresa}</h2>
                <p style={{ margin: '5px 0' }}>Factura de Venta No. {facturaGenerada.numero}</p>
                <p style={{ margin: '5px 0' }}>Fecha: {facturaGenerada.fecha}</p>
                <p style={{ margin: '5px 0' }}>Cajero: {facturaGenerada.cajero}</p>
              </div>

              <div style={{ borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px', fontSize: '0.9em' }}>
                <p style={{ margin: '3px 0' }}>Cliente: {facturaGenerada.cliente.nombre}</p>
                {facturaGenerada.cliente.documento && (
                  <p style={{ margin: '3px 0' }}>Doc: {facturaGenerada.cliente.documento}</p>
                )}
              </div>

              <div style={{ borderBottom: '1px dashed #ccc', paddingBottom: '15px', marginBottom: '15px' }}>
                <table style={{ width: '100%', textAlign: 'left', fontSize: '0.9em', tableLayout: 'fixed' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '15%' }}>Cant.</th>
                      <th style={{ width: '60%' }}>Producto</th>
                      <th style={{ width: '25%', textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facturaGenerada.items.map((item, idx) => (
                      <tr key={idx}>
                        <td style={{ verticalAlign: 'top' }}>{item.cantidad}</td>
                        <td style={{ wordBreak: 'break-word', paddingRight: '10px' }}>{item.nombre}</td>
                        <td style={{ textAlign: 'right', verticalAlign: 'top' }}>$ {(item.cantidad * item.precio_venta).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ textAlign: 'right', fontSize: '1.05em', fontWeight: 'bold', marginBottom: '20px' }}>
                {Number(facturaGenerada.descuentoBono || 0) > 0 && (
                  <>
                    <p style={{ fontSize: '0.85em', fontWeight: 'normal', margin: '4px 0' }}>
                      Subtotal: $ {Number(facturaGenerada.subtotal || 0).toLocaleString()}
                    </p>
                    <p style={{ fontSize: '0.85em', color: '#15803d', margin: '4px 0' }}>
                      {facturaGenerada.bonoEtiqueta || 'Bono'} ({facturaGenerada.bonoFacturaOrigen}): -$ {Number(facturaGenerada.descuentoBono).toLocaleString()}
                    </p>
                  </>
                )}
                <p style={{ margin: '4px 0' }}>TOTAL: $ {facturaGenerada.total.toLocaleString()}</p>
                <p style={{ fontSize: '0.82em', fontWeight: 'normal', margin: '4px 0' }}>Método: {facturaGenerada.metodo}</p>
                {facturaGenerada.montoRecibido !== null && facturaGenerada.montoRecibido !== undefined && (
                  <>
                    <p style={{ fontSize: '0.85em', fontWeight: 'normal', margin: '4px 0' }}>
                      Recibido: $ {Number(facturaGenerada.montoRecibido).toLocaleString()}
                    </p>
                    <p style={{ fontSize: '0.9em', color: '#15803d', margin: '4px 0' }}>
                      Vueltas / Cambio: $ {Number(facturaGenerada.vueltas || 0).toLocaleString()}
                    </p>
                  </>
                )}
                {facturaGenerada.esCredito && (
                  <>
                    <p style={{ fontSize: '0.85em', fontWeight: 'normal', margin: '4px 0' }}>
                      Abono inicial: $ {Number(facturaGenerada.abonoInicial || 0).toLocaleString()}
                    </p>
                    <p style={{ fontSize: '0.9em', color: '#b91c1c', margin: '4px 0' }}>
                      Saldo pendiente: $ {Number(facturaGenerada.saldoPendiente || 0).toLocaleString()}
                    </p>
                  </>
                )}
              </div>

              <div className="no-print" style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => window.print()} style={{ flex: 1, padding: '10px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>🖨️ Imprimir</button>
                <button onClick={() => setFacturaGenerada(null)} style={{ flex: 1, padding: '10px', backgroundColor: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>Cerrar</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default Ventas;