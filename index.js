const express = require('express');
const cors = require('cors');
const addressProcessor = require('./addressProcessor');

const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'thai-address-api' });
});

// GET /parse-address?text=...&province=...
app.get('/parse-address', (req, res) => {
  const { text, province } = req.query;

  if (!text) {
    return res.status(400).json({ success: false, error: 'Missing required query parameter: text' });
  }

  const result = addressProcessor.parseAddress(text, province || null);

  res.json({
    success: true,
    input: text,
    result: result || { zipcode: '', province: '', district: '', subdistrict: '' }
  });
});

// POST /parse-address  { text: "...", province: "..." }
app.post('/parse-address', (req, res) => {
  const { text, province } = req.body || {};

  if (!text) {
    return res.status(400).json({ success: false, error: 'Missing required field: text' });
  }

  const result = addressProcessor.parseAddress(text, province || null);

  res.json({
    success: true,
    input: text,
    result: result || { zipcode: '', province: '', district: '', subdistrict: '' }
  });
});

// Local dev server
if (process.env.NODE_ENV !== 'production' && !process.env.LAMBDA_TASK_ROOT) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Thai Address API running on http://localhost:${PORT}`);
  });
}

module.exports = app;
