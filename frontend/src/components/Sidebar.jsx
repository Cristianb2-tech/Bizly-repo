// src/components/Sidebar.jsx
import { useContext } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { EmpresaContext } from '../context/EmpresaContext';
import ThemeToggleButton from './ThemeToggleButton';
import { abrirPaletaComandos } from './CommandPalette';
import '../styles_components/sidebar.css';

const obtenerInicialesEmpresa = (nombre) => {
  const limpio = String(nombre || '').trim();
  if (!limpio) return 'MN';
  const palabras = limpio.split(/[\s_-]+/).filter(Boolean);
  if (palabras.length >= 2) {
    return `${palabras[0][0]}${palabras[1][0]}`.toUpperCase();
  }
  return limpio.slice(0, 2).toUpperCase();
};

const SIDEBAR_ICONS = {
  dashboard: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  ),
  ventas: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2.5 3.5h2.6l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.5l1.6-6.8H6.1" />
    </svg>
  ),
  inventario: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2.8 3.5 7.4v9.2L12 21.2l8.5-4.6V7.4L12 2.8Z" />
      <path d="M3.5 7.4 12 12l8.5-4.6" />
      <path d="M12 12v9.2" />
    </svg>
  ),
  proveedores: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="7" width="13" height="10" rx="1.8" />
      <path d="M15 10h3.5L21.5 13v4H15z" />
      <circle cx="6.5" cy="18.5" r="1.5" />
      <circle cx="18" cy="18.5" r="1.5" />
    </svg>
  ),
  clientes: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 20v-1.5a4 4 0 0 0-4-4H6.5a4 4 0 0 0-4 4V20" />
      <circle cx="9.25" cy="7.5" r="3.5" />
      <path d="M21.5 20v-1.5a3.5 3.5 0 0 0-2.6-3.4" />
      <path d="M15.8 4.2a3.5 3.5 0 0 1 0 6.6" />
    </svg>
  ),
  devoluciones: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  ),
  reportes: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5h16" />
      <rect x="6" y="11" width="3" height="8.5" rx="1" />
      <rect x="10.5" y="7" width="3" height="12.5" rx="1" />
      <rect x="15" y="4" width="3" height="15.5" rx="1" />
    </svg>
  ),
  auditoria: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 5 6v6c0 4.8 3 8.1 7 9.5 4-1.4 7-4.7 7-9.5V6l-7-3Z" />
      <path d="m9.2 12.2 2 2 3.8-4.2" />
    </svg>
  ),
  configuracion: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1Z" />
    </svg>
  ),
  logout: (
    <svg className="bizly-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
};

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', to: '/dashboard', soloAdmin: true },
  { id: 'ventas', label: 'Ventas', to: '/ventas', soloAdmin: false },
  { id: 'inventario', label: 'Inventario', to: '/inventario', soloAdmin: true },
  { id: 'proveedores', label: 'Proveedores', to: '/proveedores', soloAdmin: true },
  { id: 'clientes', label: 'Clientes', to: '/clientes', soloAdmin: false },
  { id: 'devoluciones', label: 'Devoluciones', to: '/devoluciones', soloAdmin: false },
  { id: 'reportes', label: 'Reportes', to: '/reportes', soloAdmin: true },
  { id: 'auditoria', label: 'Auditoría', to: '/auditoria', soloAdmin: true },
  { id: 'configuracion', label: 'Configuración', to: '/configuracion', soloAdmin: true },
];

function Sidebar() {
  const { nombreEmpresa, logoEmpresa, limpiarEmpresa } = useContext(EmpresaContext) || {};
  const { usuario, logout } = useContext(AuthContext) || {};
  const location = useLocation();
  const navigate = useNavigate();

  const cerrarSesion = () => {
    limpiarEmpresa?.();
    logout();
    navigate('/login');
  };

  const obtenerNombreRol = (rol) => {
    if (String(rol) === '1') return 'Administrador';
    if (String(rol) === '2' || String(rol) === '3') return 'Vendedor';
    return 'Administrador';
  };

  // Variable clave para saber si es admin (rol 1)
  const esAdmin = String(usuario?.rol || usuario?.id_rol) === '1';
  const itemsVisibles = NAV_ITEMS.filter((item) => !item.soloAdmin || esAdmin);
  const iniciales = `${usuario?.nombre?.charAt(0) || ''}${usuario?.apellido?.charAt(0) || ''}`.toUpperCase() || 'U';
  const nombreCompleto = `${usuario?.nombre || ''} ${usuario?.apellido || ''}`.trim();
  const rolTexto = obtenerNombreRol(usuario?.rol || usuario?.id_rol);
  const rutaInicio = esAdmin ? '/dashboard' : '/ventas';
  const inicialesEmpresa = obtenerInicialesEmpresa(nombreEmpresa);

  return (
    <aside className="bizly-sidebar-rail" aria-label="Menú lateral de Bizly">
      <span className="bizly-sidebar-edge-handle" aria-hidden="true" />
      {/* Logo del negocio o monograma minimalista con iniciales (sin logo por defecto de Bizly) */}
      <div className="bizly-sidebar-brand">
        <Link
          to={rutaInicio}
          onMouseDown={(e) => e.preventDefault()}
          className={`bizly-sidebar-logo-link ${!logoEmpresa ? 'bizly-sidebar-logo-link-monogram' : ''}`}
          aria-label={`${nombreEmpresa || 'Mi Negocio'} - Inicio`}
        >
          {logoEmpresa ? (
            <img
              src={logoEmpresa}
              alt={nombreEmpresa || 'Logo del negocio'}
              className="bizly-sidebar-logo"
            />
          ) : (
            <span className="bizly-sidebar-monogram" aria-hidden="true">
              {inicialesEmpresa}
            </span>
          )}
        </Link>
        <span className="bizly-sidebar-tooltip" role="tooltip">
          {nombreEmpresa || 'Mi Negocio'}
          {nombreCompleto && (
            <span className="bizly-sidebar-tooltip-sub">{nombreCompleto}</span>
          )}
        </span>
      </div>

      {/* Íconos de navegación centrados verticalmente */}
      <nav className="bizly-sidebar-nav" aria-label="Módulos principales">
        <ul className="bizly-sidebar-list">
          {itemsVisibles.map((item) => {
            const isActive = location.pathname === item.to;
            return (
              <li
                key={item.id}
                className={`bizly-sidebar-item ${isActive ? 'bizly-sidebar-item-active' : ''}`}
              >
                <span className="bizly-sidebar-indicator" aria-hidden="true" />
                <Link
                  to={item.to}
                  onMouseDown={(e) => e.preventDefault()}
                  className="bizly-sidebar-link"
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {SIDEBAR_ICONS[item.id]}
                </Link>
                <span className="bizly-sidebar-tooltip" role="tooltip">
                  {item.label}
                </span>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Comandos (Ctrl K), Tema, Perfil (Mi Cuenta) y Cerrar Sesión */}
      <div className="bizly-sidebar-footer">
        <div className="bizly-sidebar-action">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={abrirPaletaComandos}
            className="bizly-sidebar-cmdk-btn"
            aria-label="Abrir paleta de comandos (Ctrl + K)"
          >
            <span>⌘K</span>
          </button>
          <span className="bizly-sidebar-tooltip" role="tooltip">
            Paleta de Comandos
            <span className="bizly-sidebar-tooltip-sub">Atajo: Ctrl + K</span>
          </span>
        </div>

        <div className="bizly-sidebar-action">
          <ThemeToggleButton
            className="bizly-sidebar-theme-btn"
            showTooltip={true}
            tooltipClassName="bizly-sidebar-tooltip"
          />
        </div>

        <div
          className={`bizly-sidebar-action ${location.pathname === '/micuenta' ? 'bizly-sidebar-action-active' : ''}`}
        >
          <Link
            to="/micuenta"
            onMouseDown={(e) => e.preventDefault()}
            className="bizly-sidebar-avatar-btn"
            aria-label="Mi Cuenta"
            aria-current={location.pathname === '/micuenta' ? 'page' : undefined}
          >
            {iniciales}
          </Link>
          <span className="bizly-sidebar-tooltip" role="tooltip">
            Mi Cuenta · {nombreCompleto || 'Perfil'}
            <span className="bizly-sidebar-tooltip-sub">{rolTexto}</span>
          </span>
        </div>

        <div className="bizly-sidebar-action">
          <button
            type="button"
            onClick={cerrarSesion}
            className="bizly-sidebar-logout-btn"
            aria-label="Cerrar sesión"
          >
            {SIDEBAR_ICONS.logout}
          </button>
          <span className="bizly-sidebar-tooltip" role="tooltip">
            Cerrar sesión
          </span>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;