let healthy = true;

exports.flaky = (req, res) => {
  if (healthy) return res.status(200).json({ status: 'ok' });
  return res.status(500).json({ status: 'broken' });
};

exports.toggle = (req, res) => {
  healthy = !healthy;
  res.json({ data: { healthy } });
};

exports.state = (req, res) => {
  res.json({ data: { healthy } });
};
