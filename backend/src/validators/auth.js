const { z } = require('zod');

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(8).max(128)
});

const registerSchema = loginSchema.extend({
  name: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u, 'Use letters, spaces, periods, apostrophes or hyphens.'),
  // Keep existing logins compatible while preventing new truncated bcrypt inputs.
  password: loginSchema.shape.password.refine(
    (password) => Buffer.byteLength(password, 'utf8') <= 72,
    'Password must fit in 72 UTF-8 bytes.'
  )
});

const profileSchema = registerSchema.pick({ name: true }).strict();

const changePasswordSchema = z
  .object({
    currentPassword: loginSchema.shape.password,
    newPassword: registerSchema.shape.password
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'Choose a different password.'
  });

const resetPasswordSchema = z
  .object({
    email: loginSchema.shape.email,
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{32}$/, 'Enter the 32-character reset code.'),
    newPassword: registerSchema.shape.password
  })
  .strict();

module.exports = {
  registerSchema,
  loginSchema,
  profileSchema,
  changePasswordSchema,
  resetPasswordSchema
};
