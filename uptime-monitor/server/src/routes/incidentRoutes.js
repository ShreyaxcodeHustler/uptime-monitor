const router = require('express').Router();
const c = require('../controllers/incidentController');

router.get('/', c.listIncidents);
router.get('/:id', c.getIncident);
router.post('/:id/acknowledge', c.acknowledge);
router.post('/:id/resolve', c.resolve);
router.post('/:id/timeline', c.addTimeline);
router.post('/:id/notes', c.addNote);

module.exports = router;
