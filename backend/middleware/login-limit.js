const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// Only failed sign-ins count. Including the username keeps people who share a
// network address (or an unconfigured proxy) from using up each other's attempts.
module.exports = ({ limit = 10, windowMs = 15 * 60 * 1000 } = {}) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  // A database outage is not a wrong password.
  requestWasSuccessful: (req, res) => res.statusCode !== 400,
  keyGenerator: req => `${ipKeyGenerator(req.ip || '')}|${String(req.body?.username ?? '').slice(0, 255)}`,
  message: { message: 'Too many failed sign-in attempts. Please try again in 15 minutes.' },
});
