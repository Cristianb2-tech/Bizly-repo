// src/controllers/ventasController.js
const { db } = require('../db');
const { ventas, detalleVentas, productos, devoluciones, abonosCredito, usuarios } = require('../db/schema');
const { eq, and, or, desc, sql } = require('drizzle-orm');

// Genera consecutivo limpio FAC-000001 por empresa ignorando consecutivos legacy tipo timestamp (8+ dígitos)
async function generarNumeroFacturaConsecutivo(tx, tenantId, idVendedor) {
  let facturasExistentes = [];

  if (tenantId) {
    facturasExistentes = await tx
      .select({ numeroFactura: ventas.numeroFactura })
      .from(ventas)
      .innerJoin(usuarios, eq(ventas.idVendedor, usuarios.id))
      .where(eq(usuarios.idEmpresa, tenantId));
  } else if (idVendedor) {
    facturasExistentes = await tx
      .select({ numeroFactura: ventas.numeroFactura })
      .from(ventas)
      .where(eq(ventas.idVendedor, Number(idVendedor)));
  }

  let maxConsecutivo = 0;
  for (const row of facturasExistentes) {
    const match = String(row.numeroFactura || '').trim().match(/^FAC-(\d{1,6})$/i);
    if (match) {
      const num = Number(match[1]);
      if (num > maxConsecutivo) {
        maxConsecutivo = num;
      }
    }
  }

  return `FAC-${String(maxConsecutivo + 1).padStart(6, '0')}`;
}

const TIPOS_RESOLUCION_REDIMIBLES = new Set([
  'cambio_producto',
  'bono_credito',
]);

function crearErrorHttp(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// --- 1. FUNCIÓN PARA CREAR VENTAS (Transacción Atómica en Drizzle + Crédito/Fiado + Redención de Bonos/Cambios) ---
exports.crearVenta = async (req, res) => {
  try {
    const {
      id_cliente,
      id_usuario,
      total,
      metodo_pago,
      carrito,
      es_credito = false,
      abono_inicial = 0,
      id_devolucion_aplicada = null,
    } = req.body;

    if (!id_usuario || !carrito || !Array.isArray(carrito) || carrito.length === 0) {
      return res.status(400).json({ error: 'Faltan campos obligatorios o el carrito está vacío' });
    }

    const subtotalCarrito = carrito.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.precio_venta || 0),
      0
    );
    const subtotalNum = subtotalCarrito > 0 ? subtotalCarrito : Number(total || 0);

    if (Number.isNaN(subtotalNum) || subtotalNum <= 0) {
      return res.status(400).json({ error: 'El total de los productos del carrito debe ser mayor a 0.' });
    }

    const metodoNormalizado = String(metodo_pago || 'efectivo').toLowerCase();
    const esVentaCreditoSolicitada =
      Boolean(es_credito) ||
      metodoNormalizado === 'credito' ||
      metodoNormalizado.includes('crédito') ||
      metodoNormalizado.includes('fiado');

    const tenantId = req.usuario?.id_empresa
      ? Number(req.usuario.id_empresa)
      : null;

    const idDevolucionSolicitada =
      id_devolucion_aplicada !== null && id_devolucion_aplicada !== undefined && String(id_devolucion_aplicada).trim() !== ''
        ? Number(id_devolucion_aplicada)
        : null;

    if (idDevolucionSolicitada !== null && (!Number.isInteger(idDevolucionSolicitada) || idDevolucionSolicitada <= 0)) {
      return res.status(400).json({ error: 'El identificador de la devolución aplicada es inválido.' });
    }

    const resultado = await db.transaction(async (tx) => {
      let idDevolucionValida = null;
      let montoBonoAplicadoFinal = 0;

      // Revalidación estricta en servidor dentro de la transacción
      if (idDevolucionSolicitada !== null) {
        const devRows = await tx
          .select({
            id: devoluciones.id,
            tipo_resolucion: devoluciones.tipoResolucion,
            monto_reembolsado: devoluciones.montoReembolsado,
            redimido: devoluciones.redimido,
            id_empresa: usuarios.idEmpresa,
          })
          .from(devoluciones)
          .innerJoin(ventas, eq(devoluciones.idVenta, ventas.id))
          .innerJoin(usuarios, eq(ventas.idVendedor, usuarios.id))
          .where(eq(devoluciones.id, idDevolucionSolicitada));

        if (devRows.length === 0) {
          throw crearErrorHttp(404, 'La devolución aplicada no existe.');
        }

        const dev = devRows[0];
        if (tenantId && Number(dev.id_empresa) !== tenantId) {
          throw crearErrorHttp(403, 'La devolución seleccionada no pertenece a tu empresa.');
        }

        const tipoRes = String(dev.tipo_resolucion || '').trim().toLowerCase();
        if (!TIPOS_RESOLUCION_REDIMIBLES.has(tipoRes)) {
          throw crearErrorHttp(400, 'Esta devolución fue reembolsada en dinero y no es redimible.');
        }

        if (Number(dev.redimido || 0) === 1) {
          throw crearErrorHttp(400, 'Esta devolución ya fue redimida.');
        }

        const montoDisponible = Math.max(Number(dev.monto_reembolsado || 0), 0);
        montoBonoAplicadoFinal = Math.min(montoDisponible, subtotalNum);
        idDevolucionValida = dev.id;
      }

      const totalFinal = Math.max(0, subtotalNum - montoBonoAplicadoFinal);
      const esVentaCredito = esVentaCreditoSolicitada && totalFinal > 0;

      if (esVentaCredito && !id_cliente) {
        throw crearErrorHttp(400, 'Para registrar una venta a Crédito / Fiado debes seleccionar un cliente.');
      }

      const abonoNum = esVentaCredito ? Math.max(Number(abono_inicial) || 0, 0) : totalFinal;
      if (esVentaCredito && abonoNum > totalFinal) {
        throw crearErrorHttp(400, 'El abono inicial no puede ser mayor al total a pagar de la venta.');
      }

      const montoPagadoFinal = esVentaCredito ? Math.min(abonoNum, totalFinal) : totalFinal;
      const saldoPendienteFinal = esVentaCredito ? Math.max(totalFinal - montoPagadoFinal, 0) : 0;

      const numero_factura = await generarNumeroFacturaConsecutivo(tx, tenantId, id_usuario);

      let metodoValido = 'efectivo';
      if (esVentaCredito) {
        metodoValido = 'credito';
      } else if (['efectivo', 'tarjeta', 'transferencia', 'nequi', 'daviplata'].includes(metodoNormalizado)) {
        metodoValido = metodoNormalizado;
      } else if (metodoNormalizado.includes('nequi') || metodoNormalizado.includes('daviplata') || metodoNormalizado.includes('transf')) {
        metodoValido = 'transferencia';
      }

      const [ventaResult] = await tx.insert(ventas).values({
        numeroFactura: numero_factura,
        idCliente: id_cliente ? Number(id_cliente) : null,
        idVendedor: Number(id_usuario),
        subtotal: subtotalNum.toFixed(2),
        descuento: montoBonoAplicadoFinal.toFixed(2),
        total: totalFinal.toFixed(2),
        metodoPago: metodoValido,
        esCredito: esVentaCredito ? 1 : 0,
        montoPagado: montoPagadoFinal.toFixed(2),
        saldoPendiente: saldoPendienteFinal.toFixed(2),
        idDevolucionAplicada: idDevolucionValida,
        montoBonoAplicado: montoBonoAplicadoFinal.toFixed(2),
        estado: 'completada',
      });

      const id_venta = ventaResult.insertId;

      if (idDevolucionValida !== null) {
        const [updDev] = await tx
          .update(devoluciones)
          .set({
            redimido: 1,
            idVentaRedencion: id_venta,
            fechaRedencion: sql`CURRENT_TIMESTAMP`,
          })
          .where(and(eq(devoluciones.id, idDevolucionValida), eq(devoluciones.redimido, 0)));

        if (!updDev || updDev.affectedRows === 0) {
          throw crearErrorHttp(400, 'Esta devolución ya fue redimida.');
        }
      }

      if (esVentaCredito && montoPagadoFinal > 0 && id_cliente) {
        await tx.insert(abonosCredito).values({
          idEmpresa: tenantId || Number(req.usuario?.id || id_usuario) || null,
          idVenta: id_venta,
          idCliente: Number(id_cliente),
          monto: montoPagadoFinal.toFixed(2),
          metodoPago: 'efectivo',
          observaciones: 'Abono inicial al momento de la venta',
        });
      }

      for (let item of carrito) {
        const subtotalItem = Number(item.cantidad) * Number(item.precio_venta);

        await tx.insert(detalleVentas).values({
          idVenta: id_venta,
          idProducto: Number(item.id),
          cantidad: Number(item.cantidad),
          precioUnit: String(item.precio_venta),
          subtotal: String(subtotalItem),
        });

        // Solo descuenta inventario si el ítem maneja stock físico (excluye servicios)
        await tx
          .update(productos)
          .set({
            stockActual: sql`${productos.stockActual} - ${Number(item.cantidad)}`,
          })
          .where(and(eq(productos.id, Number(item.id)), eq(productos.manejaStock, 1)));
      }

      return {
        id_venta,
        numero_factura,
        subtotal: subtotalNum,
        monto_bono_aplicado: montoBonoAplicadoFinal,
        id_devolucion_aplicada: idDevolucionValida,
        total_final: totalFinal,
        es_credito: esVentaCredito ? 1 : 0,
        monto_pagado: montoPagadoFinal,
        saldo_pendiente: saldoPendienteFinal,
      };
    });

    res.status(201).json({
      mensaje: resultado.id_devolucion_aplicada
        ? 'Venta y redención registradas con éxito'
        : resultado.es_credito
          ? 'Venta a crédito registrada con éxito'
          : 'Venta registrada con éxito',
      ...resultado,
    });

  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    console.error('Error al registrar la venta:', error);
    res.status(500).json({
      error: 'Error en el servidor al procesar la venta',
      detalle: error.message,
      codigo: error.code,
    });
  }
};

// --- 2. FUNCIÓN PARA OBTENER VENTAS (DASHBOARD) ---
exports.obtenerVentas = async (req, res) => {
  try {
    const { inicio, fin } = req.query;

    const baseQuery = db
      .select({
        id: ventas.id,
        id_cliente: ventas.idCliente,
        id_vendedor: ventas.idVendedor,
        numero_factura: ventas.numeroFactura,
        estado: ventas.estado,
        subtotal: ventas.subtotal,
        descuento: ventas.descuento,
        impuesto: ventas.impuesto,
        total: ventas.total,
        metodo_pago: ventas.metodoPago,
        es_credito: ventas.esCredito,
        monto_pagado: ventas.montoPagado,
        saldo_pendiente: ventas.saldoPendiente,
        id_devolucion_aplicada: ventas.idDevolucionAplicada,
        monto_bono_aplicado: ventas.montoBonoAplicado,
        observaciones: ventas.observaciones,
        anulada_por: ventas.anuladaPor,
        motivo_anulacion: ventas.motivoAnulacion,
        created_at: ventas.createdAt,
        updated_at: ventas.updatedAt,
        total_reembolsado: sql`COALESCE((SELECT SUM(${devoluciones.montoReembolsado}) FROM devoluciones WHERE devoluciones.id_venta = ${ventas.id}), 0)`.mapWith(Number),
      })
      .from(ventas);

    let whereClause = undefined;
    if (inicio && fin) {
      whereClause = sql`DATE(${ventas.createdAt}) BETWEEN ${inicio} AND ${fin}`;
    }

    const ventasRows = await (whereClause ? baseQuery.where(whereClause) : baseQuery).orderBy(desc(ventas.createdAt));

    // Ajustamos los datos antes de enviarlos al Dashboard
    const ventasNetas = ventasRows.map(v => {
      const totalLimpio = Number(v.total) - Number(v.total_reembolsado);
      return {
        ...v,
        total_original: v.total,
        total: totalLimpio > 0 ? totalLimpio : 0,
      };
    });

    res.json(ventasNetas);
  } catch (error) {
    console.error('Error al obtener las ventas:', error);
    res.status(500).json({
      error: 'Error de servidor al cargar ventas',
      detalle: error.message,
    });
  }
};

// --- 3. FUNCIÓN PARA DEVOLUCIONES (Bloquea duplicados y soporta FAC-000007 o ID) ---
exports.obtenerProductosPorFactura = async (req, res) => {
  const rawId = req.params.id.trim();
  const numericMatch = rawId.replace(/^FAC-/i, '');
  const idNumerico = /^\d+$/.test(numericMatch) ? Number(numericMatch) : null;

  try {
    const condiciones = [eq(ventas.numeroFactura, rawId)];
    if (idNumerico !== null) {
      condiciones.push(eq(ventas.id, idNumerico));
    }

    const productosRows = await db
      .select({
        id_producto: detalleVentas.idProducto,
        nombre_producto: productos.nombre,
        cantidad_comprada: detalleVentas.cantidad,
        precio: detalleVentas.precioUnit,
        cantidad_devuelta: sql`COALESCE((
          SELECT SUM(${devoluciones.cantidad}) 
          FROM devoluciones 
          WHERE devoluciones.id_venta = ${ventas.id} AND devoluciones.id_producto = ${detalleVentas.idProducto}
        ), 0)`.mapWith(Number),
      })
      .from(detalleVentas)
      .innerJoin(productos, eq(detalleVentas.idProducto, productos.id))
      .innerJoin(ventas, eq(detalleVentas.idVenta, ventas.id))
      .where(or(...condiciones));

    if (productosRows.length === 0) {
      return res.status(404).json({ mensaje: 'Factura no encontrada.' });
    }

    const productosDisponibles = productosRows
      .map(prod => ({
        ...prod,
        cantidad: Number(prod.cantidad_comprada) - Number(prod.cantidad_devuelta),
      }))
      .filter(prod => prod.cantidad > 0);

    if (productosDisponibles.length === 0) {
      return res.status(400).json({ mensaje: 'Todos los productos de esta factura ya fueron devueltos.' });
    }

    res.json(productosDisponibles);

  } catch (error) {
    console.error('❌ ERROR AL BUSCAR FACTURA:', error);
    res.status(500).json({ 
      error: 'Error interno del servidor',
      detalle: error.message,
    });
  }
};