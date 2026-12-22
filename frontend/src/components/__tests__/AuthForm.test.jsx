import { fireEvent, render, screen } from '@testing-library/react';
import { test, expect } from 'vitest';
import AuthForm from '../AuthForm';

test('renders login form', () => {
  render(<AuthForm onAuthSuccess={() => {}} />);
  expect(screen.getByText(/sign in/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  const password = screen.getByLabelText(/^password$/i);
  expect(password).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
});

test('register form explains validation errors before making a request', () => {
  render(<AuthForm onAuthSuccess={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText('Enter a valid email address.')).toBeVisible();
  expect(screen.getByText('Enter at least 8 characters.')).toBeVisible();
  expect(screen.getByLabelText('Full name')).toHaveAttribute('aria-invalid', 'true');
});
