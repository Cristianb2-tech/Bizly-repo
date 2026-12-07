// src/context/EmpresaContext.jsx
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from './AuthContext';

export const EmpresaContext = createContext();

export const EmpresaProvider = ({ children }) => {
  const { usuario } = useContext(AuthContext) || {};
  const prevUsuarioRef = useRef(usuario);

  const [nombreEmpresa, setNombreEmpresa] = useState(() => {
    return localStorage.getItem('nombreEmpresa') || 'Mi Negocio';
  });

  const [logoEmpresa, setLogoEmpresa] = useState(() => {
    return localStorage.getItem('logoEmpresa') || '';
  });

  const actualizarNombreEmpresa = (nuevoNombre) => {
    const limpio = String(nuevoNombre || '').trim() || 'Mi Negocio';
    setNombreEmpresa(limpio);
    localStorage.setItem('nombreEmpresa', limpio);
  };

  const actualizarLogoEmpresa = (nuevoLogo) => {
    const valor = nuevoLogo ? String(nuevoLogo) : '';
    setLogoEmpresa(valor);
    if (valor) {
      localStorage.setItem('logoEmpresa', valor);
    } else {
      localStorage.removeItem('logoEmpresa');
    }
  };

  const limpiarEmpresa = () => {
    setNombreEmpresa('Mi Negocio');
    setLogoEmpresa('');
    localStorage.removeItem('nombreEmpresa');
    localStorage.removeItem('logoEmpresa');
  };

  useEffect(() => {
    // Al pasar de sesión activa a cerrada (logout), limpia rastros en memoria y localStorage
    if (prevUsuarioRef.current && !usuario) {
      limpiarEmpresa();
    }
    prevUsuarioRef.current = usuario;
  }, [usuario]);

  return (
    <EmpresaContext.Provider
      value={{
        nombreEmpresa,
        actualizarNombreEmpresa,
        logoEmpresa,
        actualizarLogoEmpresa,
        limpiarEmpresa,
      }}
    >
      {children}
    </EmpresaContext.Provider>
  );
};