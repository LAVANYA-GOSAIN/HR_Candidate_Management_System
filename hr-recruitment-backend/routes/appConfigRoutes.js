const express = require('express');
const router = express.Router();
const features = require('../config/features');

// GET /api/config
router.get('/config', (req, res) => {
  return res.json({
    useTempPasswordOnboarding: features.useTempPasswordOnboarding
  });
});

module.exports = router;
