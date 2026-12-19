const router = require('express').Router();
const mongoose = require('mongoose');
const demo = require('../controllers/demoController');
const stats = require('../controllers/statsController');

router.get('/health', (req, res) => {
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1 });
});
router.use('/services', require('./serviceRoutes'));
router.use('/incidents', require('./incidentRoutes'));
router.get('/stats/overview', stats.overview);
router.get('/demo/flaky', demo.flaky);
router.post('/demo/flaky/toggle', demo.toggle);
router.get('/demo/state', demo.state);

module.exports = router;
