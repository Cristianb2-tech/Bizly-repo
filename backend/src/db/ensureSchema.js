// src/db/ensureSchema.js
// Verificación segura y no destructiva del esquema MySQL al arrancar el servidor.
// Evita errores como "Unknown column 'id_empresa'" asegurando columnas/tablas críticas y backfill de usuarios previos.

const { pool } = require('./index');

async function columnaExiste(conn, dbName, tabla, columna) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, tabla, columna]
  );
  return Number(rows?.[0]?.total || 0) > 0;
}

async function tablaExiste(conn, dbName, tabla) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
    [dbName, tabla]
  );
  return Number(rows?.[0]?.total || 0) > 0;
}

async function asegurarColumna(conn, dbName, tabla, columna, definicionSql) {
  const existeTabla = await tablaExiste(conn, dbName, tabla);
  if (!existeTabla) return false;

  const existeCol = await columnaExiste(conn, dbName, tabla, columna);
  if (!existeCol) {
    console.warn(`[DB-SYNC] Columna faltante detectada: ${tabla}.${columna}. Aplicando ALTER TABLE seguro...`);
    await conn.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicionSql}`);
    console.log(`[DB-SYNC] Columna ${tabla}.${columna} creada correctamente.`);
    return true;
  }
  return false;
}

async function ensureSchema() {
  const dbName = process.env.DB_NAME || 'bizly_drizzle';
  let conn;

  try {
    conn = await pool.getConnection();

    // 1. Asegurar tabla empresas (sin borrar ni sobrescribir datos existentes)
    const existeEmpresas = await tablaExiste(conn, dbName, 'empresas');
    if (!existeEmpresas) {
      console.warn('[DB-SYNC] Tabla "empresas" no encontrada. Creándola automáticamente...');
      await conn.query(`
        CREATE TABLE IF NOT EXISTS \`empresas\` (
          \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`nombre\` VARCHAR(100) NOT NULL DEFAULT 'Mi Negocio',
          \`nit\` VARCHAR(20) NULL,
          \`tipo_negocio\` VARCHAR(100) DEFAULT 'general',
          \`telefono\` VARCHAR(20) NULL,
          \`email\` VARCHAR(150) NULL,
          \`direccion\` VARCHAR(255) NULL,
          \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
      console.log('[DB-SYNC] Tabla "empresas" creada correctamente.');
    } else {
      await asegurarColumna(conn, dbName, 'empresas', 'nit', 'VARCHAR(20) NULL');
      await asegurarColumna(conn, dbName, 'empresas', 'tipo_negocio', "VARCHAR(100) DEFAULT 'general'");
      await asegurarColumna(conn, dbName, 'empresas', 'telefono', 'VARCHAR(20) NULL');
      await asegurarColumna(conn, dbName, 'empresas', 'email', 'VARCHAR(150) NULL');
      await asegurarColumna(conn, dbName, 'empresas', 'direccion', 'VARCHAR(255) NULL');
    }

    // 2. Asegurar columnas críticas en tablas existentes
    await asegurarColumna(conn, dbName, 'usuarios', 'id_empresa', 'INT NULL');
    await asegurarColumna(conn, dbName, 'usuarios', 'tipo_negocio', "VARCHAR(100) DEFAULT 'general'");
    await asegurarColumna(conn, dbName, 'proveedores', 'id_empresa', 'INT NULL');
    await asegurarColumna(conn, dbName, 'ventas', 'es_credito', 'TINYINT NOT NULL DEFAULT 0');
    await asegurarColumna(conn, dbName, 'ventas', 'monto_pagado', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await asegurarColumna(conn, dbName, 'ventas', 'saldo_pendiente', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await asegurarColumna(conn, dbName, 'ventas', 'id_devolucion_aplicada', 'INT NULL');
    await asegurarColumna(conn, dbName, 'ventas', 'monto_bono_aplicado', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await asegurarColumna(
      conn,
      dbName,
      'devoluciones',
      'tipo_resolucion',
      "VARCHAR(30) NOT NULL DEFAULT 'reembolso_dinero'"
    );
    await asegurarColumna(conn, dbName, 'devoluciones', 'redimido', 'TINYINT NOT NULL DEFAULT 0');
    await asegurarColumna(conn, dbName, 'devoluciones', 'id_venta_redencion', 'INT NULL');
    await asegurarColumna(conn, dbName, 'devoluciones', 'fecha_redencion', 'DATETIME NULL');

    // 2B. Asegurar roles base (1 = Administrador, 2 = Vendedor) de forma idempotente
    const existeRoles = await tablaExiste(conn, dbName, 'roles');
    if (existeRoles) {
      await conn.query(
        `INSERT IGNORE INTO \`roles\` (\`id\`, \`nombre\`, \`descripcion\`) VALUES
          (1, 'Administrador', 'Acceso completo al sistema Bizly'),
          (2, 'Vendedor', 'Gestión de ventas, clientes y devoluciones')`
      );
    }

    // 2C. Asegurar categorías iniciales (IDs 1..6 esperados por Inventario.jsx) de forma idempotente
    const existeCategorias = await tablaExiste(conn, dbName, 'categorias');
    if (existeCategorias) {
      await conn.query(
        `INSERT IGNORE INTO \`categorias\` (\`id\`, \`nombre\`, \`descripcion\`, \`activa\`) VALUES
          (1, 'Abarrotes / General', 'Productos de abarrotes y uso general', 1),
          (2, 'Lácteos y refrigerados', 'Lácteos, quesos y productos refrigerados', 1),
          (3, 'Bebidas', 'Bebidas frías, calientes y refrescos', 1),
          (4, 'Aseo y hogar', 'Productos de limpieza y hogar', 1),
          (5, 'Cuidado personal', 'Artículos de higiene y cuidado personal', 1),
          (6, 'Tecnología / Repuestos', 'Equipos tecnológicos, accesorios y repuestos', 1)`
      );
    }

    // 3. Backfill seguro para usuarios previos con id_empresa IS NULL (ej. admin@gmail.com)
    const existeUsuarios = await tablaExiste(conn, dbName, 'usuarios');
    if (existeUsuarios) {
      const [huerfanos] = await conn.query(
        'SELECT COUNT(*) AS total FROM `usuarios` WHERE `id_empresa` IS NULL'
      );
      if (Number(huerfanos?.[0]?.total || 0) > 0) {
        const [empresasExistentes] = await conn.query(
          'SELECT id FROM `empresas` ORDER BY id ASC LIMIT 1'
        );
        let empresaBaseId = empresasExistentes?.[0]?.id;

        if (!empresaBaseId) {
          const [insertEmp] = await conn.query(
            "INSERT INTO `empresas` (`nombre`, `tipo_negocio`) VALUES ('Mi Negocio', 'general')"
          );
          empresaBaseId = insertEmp.insertId;
          console.log(`[DB-SYNC] Empresa base creada (id=${empresaBaseId}) para usuarios previos.`);
        }

        const [upd] = await conn.query(
          'UPDATE `usuarios` SET `id_empresa` = ? WHERE `id_empresa` IS NULL',
          [empresaBaseId]
        );
        console.log(
          `[DB-SYNC] Backfill aplicado: ${upd.affectedRows} usuario(s) previos asignados a id_empresa=${empresaBaseId}.`
        );
      }
    }

    console.log('[DB-SYNC] Verificación de esquema MySQL completada sin inconsistencias.');
    return { ok: true };
  } catch (error) {
    console.error('[DB-SYNC] Advertencia al verificar el esquema MySQL:', error.message);
    console.error('[DB-SYNC] Si falta sincronizar tablas nuevas, ejecuta "npm run db:sync" en backend/.');
    return { ok: false, error: error.message };
  } finally {
    if (conn) conn.release();
  }
}

module.exports = { ensureSchema };
