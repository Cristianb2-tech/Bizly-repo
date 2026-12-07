// src/components/Login.jsx
import { useContext, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { EmpresaContext } from '../context/EmpresaContext';
import ThemeToggleButton from './ThemeToggleButton';
import { API_URL } from '../config/api';
import '../styles_components/Login.css';
import logoBizly from '../assets/logo-bizly.png';

function Login() {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState('');

  const navigate = useNavigate();
  const { login } = useContext(AuthContext);
  const { actualizarNombreEmpresa } = useContext(EmpresaContext) || {};

  const iniciarSesion = async (e) => {
    e.preventDefault();
    setErrorMensaje('');
    setCargando(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: correo, password: password }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        if (data.token) {
          localStorage.setItem('token', data.token);
        } else if (data.accessToken) {
          localStorage.setItem('token', data.accessToken);
        }

        if (data.usuario && data.usuario.tipo_negocio) {
          localStorage.setItem('tipo_negocio', data.usuario.tipo_negocio);
        }

        if (data.usuario && data.usuario.empresa_nombre) {
          actualizarNombreEmpresa?.(data.usuario.empresa_nombre);
        }

        login(data.usuario);
        navigate('/dashboard');
      } else {
        setErrorMensaje(data.error || 'Correo o contraseña incorrectos. Verifica tus credenciales.');
      }
    } catch (error) {
      console.error('Error de conexión:', error);
      setErrorMensaje('No se pudo conectar con el servidor. Verifica que el backend esté activo e intenta nuevamente.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="bizly-login-page">
      {/* COLUMNA IZQUIERDA (45%): PANEL DE MARCA */}
      <aside className="bizly-login-brand-panel" aria-label="Presentación de Bizly">
        <div className="bizly-login-brand-top">
          <Link to="/" className="bizly-login-logo-link">
            <img src={logoBizly} alt="Bizly Logo" className="bizly-login-logo-img" />
            <span className="bizly-login-logo-name">Bizly</span>
          </Link>
        </div>

        <div className="bizly-login-brand-center">
          <span className="bizly-login-brand-badge">
            ● Plataforma comercial SaaS
          </span>
          <h1 className="bizly-login-brand-title">
            Control total de tu negocio en un solo lugar
          </h1>
          <p className="bizly-login-brand-subtitle">
            Administra ventas, inventario, clientes y devoluciones con visibilidad en tiempo real para tu equipo.
          </p>

          <ul className="bizly-login-highlights">
            <li className="bizly-login-highlight-item">
              <div className="bizly-login-highlight-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2.8 3.5 7.4v9.2L12 21.2l8.5-4.6V7.4L12 2.8Z" />
                  <path d="M3.5 7.4 12 12l8.5-4.6M12 12v9.2" />
                </svg>
              </div>
              <div className="bizly-login-highlight-text">
                <strong>Inventario en tiempo real</strong>
                <span>Stock sincronizado automáticamente en cada venta y alerta de mínimos.</span>
              </div>
            </li>

            <li className="bizly-login-highlight-item">
              <div className="bizly-login-highlight-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 20v-1.5a4 4 0 0 0-4-4H6.5a4 4 0 0 0-4 4V20" />
                  <circle cx="9.25" cy="7.5" r="3.5" />
                  <path d="M21.5 20v-1.5a3.5 3.5 0 0 0-2.6-3.4" />
                  <path d="M15.8 4.2a3.5 3.5 0 0 1 0 6.6" />
                </svg>
              </div>
              <div className="bizly-login-highlight-text">
                <strong>Gestión multitenant</strong>
                <span>Roles de administrador y vendedor adaptados al tipo de tu negocio.</span>
              </div>
            </li>

            <li className="bizly-login-highlight-item">
              <div className="bizly-login-highlight-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 19.5h16" />
                  <rect x="6" y="11" width="3" height="8.5" rx="1" />
                  <rect x="10.5" y="7" width="3" height="12.5" rx="1" />
                  <rect x="15" y="4" width="3" height="15.5" rx="1" />
                </svg>
              </div>
              <div className="bizly-login-highlight-text">
                <strong>Reportes claros</strong>
                <span>Informes de ventas, devoluciones y auditoría listos para exportar.</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="bizly-login-brand-bottom">
          © {new Date().getFullYear()} Bizly · Gestión comercial inteligente
        </div>
      </aside>

      {/* COLUMNA DERECHA (55%): FORMULARIO */}
      <main className="bizly-login-form-panel">
        {/* Cabecera compacta solo visible en móvil (< 900px) */}
        <div className="bizly-login-mobile-brand">
          <Link to="/" className="bizly-login-logo-link">
            <img src={logoBizly} alt="Bizly Logo" className="bizly-login-logo-img" />
            <span className="bizly-login-logo-name">Bizly</span>
          </Link>
        </div>

        <div className="bizly-login-top-bar">
          <Link to="/" className="bizly-login-back-link">
            ← Volver al inicio
          </Link>
          <ThemeToggleButton />
        </div>

        <div className="bizly-login-form-wrap">
          <div className="bizly-login-form-header">
            <h2 className="bizly-login-form-title">Bienvenido de vuelta</h2>
            <p className="bizly-login-form-subtitle">
              Inicia sesión para acceder a tu centro de comando.
            </p>
          </div>

          {errorMensaje && (
            <div className="bizly-login-error-banner" role="alert">
              <svg
                className="bizly-login-error-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{errorMensaje}</span>
            </div>
          )}

          <form onSubmit={iniciarSesion} className="bizly-login-form">
            <div className="bizly-login-field">
              <label htmlFor="bizly-email" className="bizly-login-label">
                Correo electrónico
              </label>
              <div className="bizly-login-input-wrap">
                <input
                  id="bizly-email"
                  type="email"
                  className="bizly-login-input"
                  placeholder="tu@correo.com"
                  value={correo}
                  onChange={(e) => {
                    setCorreo(e.target.value);
                    if (errorMensaje) setErrorMensaje('');
                  }}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="bizly-login-field">
              <div className="bizly-login-label-row">
                <label htmlFor="bizly-password" className="bizly-login-label">
                  Contraseña
                </label>
                <Link to="/recuperar" className="bizly-login-forgot">
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
              <div className="bizly-login-input-wrap">
                <input
                  id="bizly-password"
                  type={mostrarPassword ? 'text' : 'password'}
                  className="bizly-login-input bizly-login-input-password"
                  placeholder="Ingresa tu contraseña"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMensaje) setErrorMensaje('');
                  }}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="bizly-login-eye-btn"
                  onClick={() => setMostrarPassword((prev) => !prev)}
                  aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {mostrarPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="bizly-login-submit"
              disabled={cargando}
            >
              {cargando ? (
                <>
                  <span className="bizly-login-spinner" aria-hidden="true" />
                  Iniciando sesión...
                </>
              ) : (
                'Iniciar sesión'
              )}
            </button>
          </form>

          <div className="bizly-login-footer">
            ¿No tienes cuenta?
            <Link to="/registro" className="bizly-login-register-link">
              Crear cuenta
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Login;