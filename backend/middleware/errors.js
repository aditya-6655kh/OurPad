// Last-resort handler: JSON for every error, without exposing internals.
// Both keys are sent because account routes use `message` and note routes `error`.
module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  let text = 'Internal server error';
  if (error.type === 'entity.parse.failed') text = 'Request body is not valid JSON';
  else if (status === 413) text = 'Request is too large';
  else if (status < 500) text = 'Invalid request';
  else console.error('Request failed:', error.message);
  res.status(status).json({ message: text, error: text });
};
