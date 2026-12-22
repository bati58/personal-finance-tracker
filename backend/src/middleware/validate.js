const { sendValidationError } = require('../utils/errors');

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      const details = parsed.error.flatten();
      return sendValidationError(res, details.formErrors[0] || 'Check the submitted fields.', details);
    }
    req.validated = parsed.data;
    return next();
  };
}

module.exports = validate;
