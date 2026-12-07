// src/routes/devolucionRoutes.js
const express = require('express');
const router = express.Router();
const devolucionController = require('../controllers/devolucionController');
const { verificarToken } = require('../middlewares/authMiddleware');

// Ruta GET protegida para el Informe completo de Devoluciones (resumen + detalle + filtros)
router.get('/informe', verificarToken, devolucionController.obtenerInformeDevoluciones);

// Ruta GET protegida para validar un bono o cambio redimible por número de factura
router.get('/validar/:numeroFactura', verificarToken, devolucionController.validarDevolucionRedimible);

// Ruta GET para listar todas las devoluciones
router.get('/', devolucionController.obtenerDevoluciones);

// Ruta POST para procesar la devolución
router.post('/', devolucionController.crearDevolucion);

module.exports = router;