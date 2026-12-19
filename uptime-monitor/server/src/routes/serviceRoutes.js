const router = require('express').Router();
const c = require('../controllers/serviceController');

router.route('/').get(c.listServices).post(c.createService);
router.route('/:id').get(c.getService).patch(c.updateService).delete(c.deleteService);
router.post('/:id/ping', c.pingNow);
router.get('/:id/checks', c.listChecks);

module.exports = router;
