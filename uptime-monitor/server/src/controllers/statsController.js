const asyncHandler = require('../utils/asyncHandler');
const { getOverview } = require('../services/statsService');

exports.overview = asyncHandler(async (req, res) => {
  res.json({ data: await getOverview() });
});
