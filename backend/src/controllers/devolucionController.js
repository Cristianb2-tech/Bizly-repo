// src/controllers/devolucionController.js
const { db } = require('../db');
const { devoluciones, ventas, clientes, productos, usuarios, detalleVentas, movimientosInventario } = require('../db/schema');
const { eq, and, or, desc, sql } = require('drizzle-orm');

const TIPOS_RESOLUCION_VALIDOS = new Set([
  'reembolso_dinero',
  'cambio_producto',
  'bono_credito',
]);

const normalizarTipoResolucion = (valor) => {
  const limpio = String(valor || 'reembolso_dinero').trim().toLowerCase();
  return TIPOS_RESOLUCION_VALIDOS.has(limpio) ? limpio : 'reembolso_dinero';
};

const TIPOS_RESOLUCION_REDIMIBLES = new Set([
  'cambio_producto',
  'bono_credito',
]);

// Validar si existe un bono o cambio disponible (no redimido) para un número de factura
exports.validarDevolucionRedimible = async (req, res) => {
  try {
    const rawFactura = String(req.params.numeroFactura || req.query.numeroFactura || '').trim();
    if (!rawFactura) {
      return res.status(400).json({ error: 'Debes ingresar el número de factura de la devolución.' });
    }

    const tenantId = req.usuario?.id_empresa ? Number(req.usuario.id_empresa) : null;
    const soloDigitos = rawFactura.replace(/^FAC-/i, '');
    const esNumerico = /^\d+$/.test(soloDigitos);

    const matchFactura = [sql`UPPER(${ventas.numeroFactura}) = UPPER(${rawFactura})`];
    if (esNumerico) {
      const normalizada6 = `FAC-${soloDigitos.padStart(6, '0')}`;
      matchFactura.push(sql`UPPER(${ventas.numeroFactura}) = UPPER(${normalizada6})`);
      matchFactura.push(eq(ventas.id, Number(soloDigitos)));
    }

    const condiciones = [or(...matchFactura)];
    if (tenantId) {
      condiciones.push(eq(usuarios.idEmpresa, tenantId));
    }

    const rows = await db
      .select({
        id: devoluciones.id,
        id_venta: devoluciones.idVenta,
        numero_factura: ventas.numeroFactura,
        tipo_resolucion: devoluciones.tipoResolucion,
        monto_reembolsado: devoluciones.montoReembolsado,
        cantidad: devoluciones.cantidad,
        redimido: devoluciones.redimido,
        id_venta_redencion: devoluciones.idVentaRedencion,
        fecha_redencion: devoluciones.fechaRedencion,
        fecha: devoluciones.createdAt,
        producto_nombre: productos.nombre,
        id_producto: devoluciones.idProducto,
      })
      .from(devoluciones)
      .innerJoin(ventas, eq(devoluciones.idVenta, ventas.id))
      .innerJoin(usuarios, eq(ventas.idVendedor, usuarios.id))
      .leftJoin(productos, eq(devoluciones.idProducto, productos.id))
      .where(and(...condiciones))
      .orderBy(desc(devoluciones.id));

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'No hay bono/cambio disponible para esa factura.',
      });
    }

    const elegibles = rows.filter((r) =>
      TIPOS_RESOLUCION_REDIMIBLES.has(normalizarTipoResolucion(r.tipo_resolucion))
    );

    if (elegibles.length === 0) {
      return res.status(400).json({
        error: 'La devolución de esta factura fue resuelta con reembolso de dinero y no genera bono ni cambio.',
      });
    }

    const disponibles = elegibles.filter((r) => Number(r.redimido || 0) === 0);

    if (disponibles.length === 0) {
      return res.status(400).json({
        error: 'Esta devolución ya fue redimida.',
      });
    }

    const elegida = disponibles[0];
    return res.status(200).json({
      id: elegida.id,
      id_venta_origen: elegida.id_venta,
      numero_factura: elegida.numero_factura,
      tipo_resolucion: normalizarTipoResolucion(elegida.tipo_resolucion),
      producto: elegida.producto_nombre || `Producto #${elegida.id_producto}`,
      cantidad: Number(elegida.cantidad || 1),
      monto: Number(elegida.monto_reembolsado || 0),
      fecha: elegida.fecha,
    });
  } catch (error) {
    console.error('Error al validar devolución redimible:', error);
    return res.status(500).json({
      error: 'Error interno al validar la factura de devolución.',
      detalle: error.message,
    });
  }
};

// Obtener todas las devoluciones registradas
exports.obtenerDevoluciones = async (req, res) => {
  try {
    const rows = await db
      .select({
        id: devoluciones.id,
        id_venta: devoluciones.idVenta,
        id_producto: devoluciones.idProducto,
        id_usuario: devoluciones.idUsuario,
        cantidad: devoluciones.cantidad,
        motivo: devoluciones.motivo,
        tipo_resolucion: devoluciones.tipoResolucion,
        estado: devoluciones.estado,
        monto_reembolsado: devoluciones.montoReembolsado,
        redimido: devoluciones.redimido,
        id_venta_redencion: devoluciones.idVentaRedencion,
        fecha_redencion: devoluciones.fechaRedencion,
        created_at: devoluciones.createdAt,
        updated_at: devoluciones.updatedAt,
      })
      .from(devoluciones)
      .orderBy(desc(devoluciones.id));

    res.status(200).json(rows);
  } catch (error) {
    console.error('Error al obtener devoluciones:', error);
    res.status(500).json({
      error: 'Error interno al consultar las devoluciones',
      detalle: error.message,
    });
  }
};

// Informe completo de devoluciones con filtros y resumen agregado
exports.obtenerInformeDevoluciones = async (req, res) => {
  try {
    const { fechaInicio, fechaFin, motivo } = req.query;
    const usuarioAuth = req.usuario;

    const condiciones = [];

    // Filtro multitenant / aislamiento por usuario autenticado:
    // Los vendedores solo consultan sus propias devoluciones/ventas; el admin consulta su operación
    if (usuarioAuth && String(usuarioAuth.rol) !== '1') {
      condiciones.push(
        or(
          eq(devoluciones.idUsuario, Number(usuarioAuth.id)),
          eq(ventas.idVendedor, Number(usuarioAuth.id))
        )
      );
    }

    if (fechaInicio && /^\d{4}-\d{2}-\d{2}$/.test(String(fechaInicio).trim())) {
      const inicioLimpio = String(fechaInicio).trim();
      condiciones.push(sql`DATE(${devoluciones.createdAt}) >= ${inicioLimpio}`);
    }

    if (fechaFin && /^\d{4}-\d{2}-\d{2}$/.test(String(fechaFin).trim())) {
      const finLimpio = String(fechaFin).trim();
      condiciones.push(sql`DATE(${devoluciones.createdAt}) <= ${finLimpio}`);
    }

    if (motivo && String(motivo).trim() !== '') {
      const patron = `%${String(motivo).trim().toLowerCase()}%`;
      condiciones.push(sql`LOWER(${devoluciones.motivo}) LIKE ${patron}`);
    }

    const baseQuery = db
      .select({
        id: devoluciones.id,
        fecha: devoluciones.createdAt,
        id_venta: devoluciones.idVenta,
        numero_factura: ventas.numeroFactura,
        cliente_nombre: clientes.nombre,
        cliente_apellido: clientes.apellido,
        id_producto: devoluciones.idProducto,
        producto_nombre: productos.nombre,
        tipo_item: productos.tipoItem,
        cantidad: devoluciones.cantidad,
        motivo: devoluciones.motivo,
        tipo_resolucion: devoluciones.tipoResolucion,
        estado: devoluciones.estado,
        monto_reembolsado: devoluciones.montoReembolsado,
        redimido: devoluciones.redimido,
        id_venta_redencion: devoluciones.idVentaRedencion,
        fecha_redencion: devoluciones.fechaRedencion,
        usuario_nombre: usuarios.nombre,
        usuario_apellido: usuarios.apellido,
      })
      .from(devoluciones)
      .leftJoin(ventas, eq(devoluciones.idVenta, ventas.id))
      .leftJoin(clientes, eq(ventas.idCliente, clientes.id))
      .leftJoin(productos, eq(devoluciones.idProducto, productos.id))
      .leftJoin(usuarios, eq(devoluciones.idUsuario, usuarios.id));

    const rows = await (condiciones.length > 0 ? baseQuery.where(and(...condiciones)) : baseQuery)
      .orderBy(desc(devoluciones.createdAt), desc(devoluciones.id));

    // Construir detalle normalizado y métricas agregadas del resumen
    let montoTotalDevuelto = 0;
    let unidadesDevueltas = 0;
    const conteoPorProducto = new Map();

    const detalle = rows.map((row) => {
      const valor = Number(row.monto_reembolsado || 0);
      const cantidad = Number(row.cantidad || 0);
      montoTotalDevuelto += valor;
      unidadesDevueltas += cantidad;

      const nombreProd = row.producto_nombre || `Ítem #${row.id_producto}`;
      const prodKey = String(row.id_producto || nombreProd);
      const acumulado = conteoPorProducto.get(prodKey) || {
        id_producto: row.id_producto,
        nombre: nombreProd,
        tipo_item: row.tipo_item || 'producto',
        unidades: 0,
        devoluciones: 0,
        monto_total: 0,
      };
      acumulado.unidades += cantidad;
      acumulado.devoluciones += 1;
      acumulado.monto_total += valor;
      conteoPorProducto.set(prodKey, acumulado);

      const nombreCliente = row.cliente_nombre
        ? `${row.cliente_nombre} ${row.cliente_apellido || ''}`.trim()
        : 'Consumidor Final';

      const responsable = row.usuario_nombre
        ? `${row.usuario_nombre} ${row.usuario_apellido || ''}`.trim()
        : 'Sistema';

      return {
        id: row.id,
        fecha: row.fecha,
        id_venta: row.id_venta,
        numero_factura: row.numero_factura || `FAC-${String(row.id_venta || 0).padStart(6, '0')}`,
        cliente: nombreCliente,
        id_producto: row.id_producto,
        producto: nombreProd,
        tipo_item: row.tipo_item || 'producto',
        cantidad,
        motivo: row.motivo || 'Sin motivo',
        tipo_resolucion: normalizarTipoResolucion(row.tipo_resolucion),
        estado: row.estado || 'aprobada',
        valor,
        redimido: Number(row.redimido || 0) === 1,
        id_venta_redencion: row.id_venta_redencion || null,
        fecha_redencion: row.fecha_redencion || null,
        responsable,
      };
    });

    let productoMasDevuelto = null;
    for (const item of conteoPorProducto.values()) {
      if (
        !productoMasDevuelto ||
        item.unidades > productoMasDevuelto.unidades ||
        (item.unidades === productoMasDevuelto.unidades && item.monto_total > productoMasDevuelto.monto_total)
      ) {
        productoMasDevuelto = item;
      }
    }

    res.status(200).json({
      filtros: {
        fechaInicio: fechaInicio || null,
        fechaFin: fechaFin || null,
        motivo: motivo || null,
      },
      resumen: {
        total_devoluciones: detalle.length,
        monto_total_devuelto: montoTotalDevuelto,
        unidades_devueltas: unidadesDevueltas,
        producto_mas_devuelto: productoMasDevuelto,
      },
      detalle,
    });
  } catch (error) {
    console.error('Error al generar informe de devoluciones:', error);
    res.status(500).json({
      error: 'Error interno al generar el informe de devoluciones',
      detalle: error.message,
    });
  }
};

// Procesar una nueva devolución (Transacción en Drizzle)
exports.crearDevolucion = async (req, res) => {
  try {
    const {
      id_venta,
      id_producto,
      id_usuario,
      cantidad,
      motivo,
      monto_reembolso,
      dar_de_baja,
      tipo_resolucion,
    } = req.body;
    const usuarioResponsable = req.usuario?.id || id_usuario || 1;

    if (tipo_resolucion !== undefined && tipo_resolucion !== null && String(tipo_resolucion).trim() !== '') {
      const resolucionLimpia = String(tipo_resolucion).trim().toLowerCase();
      if (!TIPOS_RESOLUCION_VALIDOS.has(resolucionLimpia)) {
        return res.status(400).json({
          error: 'Tipo de resolución inválido. Opciones válidas: reembolso_dinero, cambio_producto, bono_credito.',
        });
      }
    }
    const tipoResolucionFinal = normalizarTipoResolucion(tipo_resolucion);

    const resultado = await db.transaction(async (tx) => {
      // 1. Buscamos el ID real de la venta
      const ventaRaw = String(id_venta || '').trim();
      const condiciones = [eq(ventas.numeroFactura, ventaRaw)];
      if (/^\d+$/.test(ventaRaw)) {
        condiciones.push(eq(ventas.id, Number(ventaRaw)));
      }

      const ventaList = await tx
        .select({
          id: ventas.id,
          numero_factura: ventas.numeroFactura,
          id_cliente: ventas.idCliente,
        })
        .from(ventas)
        .where(or(...condiciones));

      if (ventaList.length === 0) {
        const notFoundError = new Error('VENTA_NO_ENCONTRADA');
        notFoundError.code = 'VENTA_NO_ENCONTRADA';
        throw notFoundError;
      }

      const ventaRealId = ventaList[0].id;
      const numeroFacturaVenta = ventaList[0].numero_factura;
      const idCliente = ventaList[0].id_cliente;

      // 2. Traer datos del cliente para la nueva factura
      let cliente = { nombre: 'Consumidor Final', documento: '', telefono: '', direccion: '' };
      if (idCliente) {
        const clienteData = await tx
          .select({
            nombre: clientes.nombre,
            apellido: clientes.apellido,
            documento: clientes.documento,
            telefono: clientes.telefono,
            direccion: clientes.direccion,
          })
          .from(clientes)
          .where(eq(clientes.id, idCliente));

        if (clienteData.length > 0) {
          cliente = {
            nombre: `${clienteData[0].nombre} ${clienteData[0].apellido}`,
            documento: clienteData[0].documento || '',
            telefono: clienteData[0].telefono || '',
            direccion: clienteData[0].direccion || '',
          };
        }
      }

      // 3. Guardamos la devolución
      const [devolucionResult] = await tx.insert(devoluciones).values({
        idVenta: ventaRealId,
        idProducto: Number(id_producto),
        idUsuario: Number(usuarioResponsable),
        cantidad: Number(cantidad),
        montoReembolsado: String(monto_reembolso || 0),
        motivo,
        tipoResolucion: tipoResolucionFinal,
        estado: 'aprobada',
      });
      const idDevolucion = devolucionResult.insertId;
      const numComprobante = String(idDevolucion).padStart(6, '0');

      // 4. Info del producto devuelto
      const prodInfo = await tx
        .select({
          stock_actual: productos.stockActual,
          nombre: productos.nombre,
        })
        .from(productos)
        .where(eq(productos.id, Number(id_producto)));

      const stockActual = prodInfo[0]?.stock_actual || 0;
      const nombreProducto = prodInfo[0]?.nombre || '';
      let stockDespues = stockActual;

      // 5. Lógica de inventario (Baja vs Regreso)
      if (!dar_de_baja) {
        stockDespues = stockActual + Number(cantidad);
        await tx
          .update(productos)
          .set({ stockActual: stockDespues })
          .where(eq(productos.id, Number(id_producto)));

        await tx.insert(movimientosInventario).values({
          idProducto: Number(id_producto),
          idUsuario: Number(usuarioResponsable),
          tipoMovimiento: 'devolucion',
          cantidad: Number(cantidad),
          stockAnterior: Number(stockActual),
          stockNuevo: Number(stockDespues),
          motivo: motivo || 'Devolución de producto',
        });
      } else {
        await tx.insert(movimientosInventario).values({
          idProducto: Number(id_producto),
          idUsuario: Number(usuarioResponsable),
          tipoMovimiento: 'ajuste',
          cantidad: Number(cantidad),
          stockAnterior: Number(stockActual),
          stockNuevo: Number(stockActual),
          motivo: 'Baja por Devolución: ' + (motivo || ''),
        });
      }

      // 6. Consultamos qué productos le quedan disponibles de esa factura
      const productosFactura = await tx
        .select({
          producto: productos.nombre,
          comprada: detalleVentas.cantidad,
          precio: detalleVentas.precioUnit,
          devuelta: sql`COALESCE((
            SELECT SUM(${devoluciones.cantidad}) 
            FROM devoluciones 
            WHERE devoluciones.id_venta = ${ventas.id} AND devoluciones.id_producto = ${detalleVentas.idProducto}
          ), 0)`.mapWith(Number),
        })
        .from(detalleVentas)
        .innerJoin(productos, eq(detalleVentas.idProducto, productos.id))
        .innerJoin(ventas, eq(detalleVentas.idVenta, ventas.id))
        .where(eq(ventas.id, ventaRealId));

      const productosRestantes = productosFactura
        .map(p => ({
          nombre: p.producto,
          cantidad_restante: Number(p.comprada) - Number(p.devuelta),
          precio: p.precio,
        }))
        .filter(p => p.cantidad_restante > 0);

      return {
        numComprobante,
        numeroFacturaVenta,
        cliente,
        nombreProducto,
        cantidad,
        monto_reembolso,
        tipoResolucion: tipoResolucionFinal,
        productosRestantes,
      };
    });

    res.status(201).json({
      mensaje: 'Devolución procesada con éxito',
      ticket: {
        num_comprobante: resultado.numComprobante,
        num_factura_origen: resultado.numeroFacturaVenta,
        fecha: new Date().toLocaleString(),
        cliente: resultado.cliente,
        tipo_resolucion: resultado.tipoResolucion,
        item_devuelto: {
          nombre: resultado.nombreProducto,
          cantidad: resultado.cantidad,
          reembolso: resultado.monto_reembolso,
          tipo_resolucion: resultado.tipoResolucion,
        },
        items_restantes: resultado.productosRestantes,
      },
    });

  } catch (error) {
    if (error.code === 'VENTA_NO_ENCONTRADA' || error.message === 'VENTA_NO_ENCONTRADA') {
      return res.status(404).json({ error: 'Venta no encontrada' });
    }
    console.error('Error al crear devolución:', error);
    res.status(500).json({ error: 'Error interno al procesar la devolución', detalle: error.message });
  }
};