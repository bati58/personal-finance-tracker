function sendError(res, status, message, code = 'ERROR', details) {
  return res.status(status).json({ error: { message, code, details } });
}

function sendValidationError(res, message, details) {
  return sendError(res, 400, message, 'VALIDATION_ERROR', details);
}

module.exports = { sendError, sendValidationError };
